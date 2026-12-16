import { dueFollow, isDeferred } from "./later.js";
import { repoFor } from "./reviewFlow.js";
import { todayKey, nowHM, applyRollover } from "./logic.js";
import { finishCycle, focusAt, moveCycle } from "./cycle.js";
import { orderedTasks } from "./ordering.js";
import { defaultData } from "./seed.js";

export const DEFAULT_SETTINGS = {
  focusMinutes: 25,
  breakMinutes: 5,
  dailyMinutes: 240,
  theme: "dark",
  quietDuringFocus: true,
  desktopNotifications: false,
};
export const emptyTimer = () => ({
  phase: "focus",
  running: false,
  startedAt: null,
  elapsed: 0,
  duration: 1500,
  hasStarted: false,
});
const positive = (value, fallback) =>
  Number.isFinite(Number(value)) && Number(value) > 0
    ? Number(value)
    : fallback;
export const newId = () =>
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const DEFAULT_KINDS = ["工作", "個人", "溝通"];

export function isWaiting(task) {
  return (
    !task?.done &&
    task?.cycle?.closedAt == null &&
    task?.cycle?.entries?.at(-1)?.stage === "waiting"
  );
}

function nextTaskId(data, now) {
  const queue = orderedTasks(data, now).filter((t) => !isDeferred(t, now));
  return (queue.find((task) => !isWaiting(task)) ?? queue[0])?.id ?? null;
}

function registerOptions(data, item) {
  const result = {};
  if (item.project && !data.projects.includes(item.project))
    result.projects = [...data.projects, item.project];
  if (item.kind && !data.kinds.includes(item.kind))
    result.kinds = [...data.kinds, item.kind];
  return result;
}

const planningFields = (item = {}) => ({
  kind: item.kind || "工作",
  priority: item.priority || "中",
  tags: Array.isArray(item.tags) ? item.tags : [],
  targetDate: item.targetDate || "",
  remindAt: item.remindAt ?? null,
});

/** Upgrade older JSON files without discarding tasks, notes, or archived days. */
export function normalizeData(raw, now = Date.now()) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.tasks))
    throw new Error("invalid data");
  const data = { ...defaultData(), ...raw };
  data.settings = { ...DEFAULT_SETTINGS, ...raw.settings };
  for (const [key, max] of [
    ["focusMinutes", 120],
    ["breakMinutes", 60],
    ["dailyMinutes", 720],
  ]) {
    data.settings[key] = Math.min(
      max,
      positive(data.settings[key], DEFAULT_SETTINGS[key]),
    );
  }
  data.tasks = raw.tasks.map((t) => ({
    createdAt: null,
    completedAt: null,
    notifiedAt: null,
    note: "",
    steps: [],
    totalSec: 0,
    estimateMin: 25,
    ...t,
    ...planningFields(t),
  }));
  data.ideas = (raw.ideas || []).map((idea, i) => ({
    completedAt: null,
    id: `legacy-${i}`,
    createdAt: null,
    reminder: "none",
    remindAt: null,
    readyAt: null,
    notifiedAt: null,
    done: false,
    ...idea,
    ...planningFields(idea),
  }));
  data.documents = raw.documents || [];
  data.kinds = [
    ...new Set([
      ...DEFAULT_KINDS,
      ...(raw.kinds || []),
      ...data.tasks.map((t) => t.kind),
      ...data.ideas.map((i) => i.kind),
    ]),
  ].filter(Boolean);
  data.projects = [
    ...new Set([
      "未分類",
      ...(raw.projects || []),
      ...data.tasks.map((t) => t.project),
      ...data.ideas.map((i) => i.project),
      ...data.documents.map((d) => d.project),
    ]),
  ].filter(Boolean);
  if (!data.tasks.some((t) => t.id === data.currentId && !t.done))
    data.currentId = nextTaskId(data, now);
  data.timer = raw.timer
    ? { ...emptyTimer(), ...raw.timer }
    : { ...emptyTimer(), elapsed: Math.max(0, Number(raw.elapsed) || 0) };
  data.timer.hasStarted ||= data.timer.running || data.timer.elapsed > 0;
  data.timer.duration = positive(
    data.timer.duration,
    data.settings.focusMinutes * 60,
  );
  if (!data.currentId && data.timer.phase === "focus")
    data.timer = emptyTimer();
  data.activeDate ||= todayKey(new Date(now));
  data.elapsed = 0; // the timer now owns uncommitted elapsed time
  return advanceTime(data, now);
}

export function timerElapsed(data, now = Date.now()) {
  const timer = data.timer;
  const extra =
    timer.running && timer.startedAt != null
      ? Math.max(0, (now - timer.startedAt) / 1000)
      : 0;
  const elapsed = Math.max(0, timer.elapsed + extra);
  return data.mode === "pomodoro" || timer.phase === "break"
    ? Math.min(timer.duration, elapsed)
    : elapsed;
}

export function liveFocusSeconds(data, now = Date.now()) {
  return data.timer.phase === "focus" ? timerElapsed(data, now) : 0;
}

function releaseBreakReminders(data, now) {
  return {
    ...data,
    ideas: data.ideas.map((idea) =>
      !idea.done && idea.reminder === "break" && !idea.readyAt
        ? { ...idea, readyAt: now }
        : idea,
    ),
  };
}

function recordSpan(data, now) {
  const { phase, running, startedAt: at } = data.timer;
  if (phase !== "focus" || !running || at == null || now <= at) return data;
  return {
    ...data,
    tasks: data.tasks.map((task) =>
      task.id === data.currentId
        ? {
            ...task,
            focusSpans: [...(task.focusSpans || []), { at, until: now }],
          }
        : task,
    ),
  };
}

function commitFocus(data, now) {
  if (data.timer.phase !== "focus") return data;
  data = recordSpan(data, now);
  const elapsed = timerElapsed(data, now);
  return {
    ...data,
    tasks: data.tasks.map((t) =>
      t.id === data.currentId ? { ...t, totalSec: t.totalSec + elapsed } : t,
    ),
    timer: { ...data.timer, running: false, startedAt: null, elapsed: 0 },
  };
}

/** Run outside render: stop completed rounds exactly once; never count a break as work. */
function finishExpiredTimer(data, now) {
  const t = data.timer;
  if (
    !t.running ||
    (data.mode !== "pomodoro" && t.phase !== "break") ||
    timerElapsed(data, now) < t.duration
  )
    return data;
  const endedAt = t.startedAt + Math.max(0, t.duration - t.elapsed) * 1000;
  let next = t.phase === "focus" ? commitFocus(data, endedAt) : data;
  next = releaseBreakReminders(next, endedAt);
  return {
    ...next,
    timer: {
      ...emptyTimer(),
      phase: t.phase === "focus" ? "focusDone" : "breakDone",
    },
    lastTimerEvent: {
      id: `${t.phase}-${endedAt}`,
      phase: t.phase,
      at: endedAt,
    },
  };
}

/** Midnight splits running work across local days, including a throttled/asleep tab. */
export function advanceTime(data, now = Date.now()) {
  let next = data;
  const key = todayKey(new Date(now));
  let guard = 0;
  while (next.activeDate < key && guard++ < 3660) {
    const boundary = new Date(`${next.activeDate}T00:00:00`);
    boundary.setDate(boundary.getDate() + 1);
    const at = boundary.getTime();
    if (!Number.isFinite(at)) break;
    next = finishExpiredTimer(next, at);
    const timer = next.timer;
    const elapsed = timerElapsed(next, at);
    const id = next.currentId;
    if (timer.phase === "focus") next = commitFocus(next, at);
    next = applyRollover(next, todayKey(boundary));
    next.currentId = next.tasks.some((t) => t.id === id && !isDeferred(t, at))
      ? id
      : nextTaskId(next, at);
    // Only carry a timer when it still belongs to a carried task (or a break).
    if (timer.phase === "focus") {
      next.timer = {
        ...timer,
        elapsed: 0,
        startedAt: timer.running ? at : null,
        duration:
          next.mode === "pomodoro"
            ? Math.max(0, timer.duration - elapsed)
            : timer.duration,
      };
    } else next.timer = timer;
  }
  return finishExpiredTimer(next, now);
}

function dueItems(items, now) {
  const today = todayKey(new Date(now));
  return items.filter((item) => {
    if (item.done || item.dismissedAt != null) return false;
    if (item.reminder === "break")
      return item.readyAt != null && item.readyAt <= now;
    if (item.remindAt != null) return item.remindAt <= now;
    return item.targetDate && item.targetDate <= today;
  });
}

export function dueIdeas(data, now = Date.now()) {
  return dueItems(data.ideas, now);
}

export function dueTasks(data, now = Date.now()) {
  const regular = dueItems(data.tasks, now).filter(
    (t) => !isDeferred(t, now) && !(t.later?.alertAt > now),
  );
  for (const task of data.tasks) {
    const info = dueFollow(task, now);
    if (!info) continue;
    const index = regular.indexOf(task);
    const alert = {
      ...task,
      title:
        (info.aiAt != null
          ? "追蹤 AI"
          : info.person
            ? "追蹤 " + info.person
            : "稍後處理") +
        " · " +
        task.title,
      notifiedAt: info.notifiedAt,
    };
    if (index < 0) regular.push(alert);
    else regular[index] = alert;
  }
  return regular;
}

function updateSchedule(item, patch) {
  const next = { ...item, ...patch };
  if (
    ["targetDate", "remindAt", "reminder", "readyAt"].some(
      (key) => next[key] !== item[key],
    )
  ) {
    next.notifiedAt = null;
    next.dismissedAt = null;
  }
  return next;
}

export function createIdea(text, choice, custom, data, now = Date.now()) {
  const at =
    choice === "custom"
      ? new Date(custom).getTime()
      : now + Number(choice) * 60000;
  if (
    (choice === "custom" || !["break", "none"].includes(choice)) &&
    (!Number.isFinite(at) || at <= now)
  ) {
    throw new Error("請選擇未來的提醒時間。");
  }
  return {
    ...planningFields(),
    completedAt: null,
    id: newId(),
    text: text.trim(),
    time: nowHM(new Date(now)),
    createdAt: now,
    done: false,
    reminder: ["break", "none"].includes(choice) ? choice : "time",
    remindAt: ["break", "none"].includes(choice) ? null : at,
    readyAt:
      choice === "break" &&
      (!data.timer.running || data.timer.phase !== "focus")
        ? now
        : null,
    notifiedAt: null,
  };
}

export function planSummary(data, now = Date.now()) {
  const live = liveFocusSeconds(data, now);
  const spent = data.tasks.reduce((n, t) => n + t.totalSec, live) / 60;
  const remaining = data.tasks
    .filter((t) => !t.done)
    .reduce(
      (n, t) =>
        n +
        Math.max(
          0,
          (t.estimateMin || 0) -
            (t.totalSec + (t.id === data.currentId ? live : 0)) / 60,
        ),
      0,
    );
  return {
    spent,
    remaining,
    budget: data.settings.dailyMinutes,
    over: Math.max(0, spent + remaining - data.settings.dailyMinutes),
  };
}

/** A single transition path prevents losing elapsed time on task or mode switches. */
export function transition(input, action, now = Date.now()) {
  let data = advanceTime(input, now);
  const current = () => data.tasks.find((t) => t.id === data.currentId);
  switch (action.type) {
    case "undo": {
      const patch = action.undo.patch(data);
      return patch ? { ...data, ...patch } : data;
    }
    case "dayNote":
      return {
        ...data,
        dayNotes: { ...data.dayNotes, [action.date]: action.note },
      };
    case "tick":
      return data;
    case "saveReview": {
      const task = data.tasks.find((t) => t.id === action.id);
      if (!task || task.done) return data;
      const review = action.review;
      const patch = { review };
      if (task.review?.reportKey && task.review.reportKey !== review.reportKey)
        patch.reviewHistory = [...(task.reviewHistory || []), task.review];
      if (
        review.acceptedAt &&
        !task.review?.acceptedAt &&
        task.cycle &&
        !task.cycle.closedAt
      ) {
        if (task.id === data.currentId && data.timer.phase === "focus")
          data = transition(data, { type: "pause", silent: true }, now);
        patch.cycle = moveCycle(
          task.cycle,
          "push",
          now,
          focusAt(data, task.id, liveFocusSeconds(data, now)),
        );
      }
      return transition(data, { type: "updateTask", id: task.id, patch }, now);
    }
    case "reviewReady": {
      const t = data.tasks.find((t) => t.id === action.id);
      if (
        !t ||
        t.done ||
        repoFor(data, t) !== action.repo ||
        !action.head ||
        t.review?.returnedHead === action.head
      )
        return data;
      const last = t.cycle?.entries.at(-1);
      const at = Math.min(now, Math.floor(action.at || now));
      if (isWaiting(t) && at < last.at) return data;
      if (
        t.reviewReady?.head === action.head &&
        t.reviewReady.repo === action.repo
      )
        return data;
      const patch = {
        reviewReady: { head: action.head, at, repo: action.repo },
      };
      if (isWaiting(t))
        patch.cycle = moveCycle(t.cycle, "ready", at, focusAt(data, t.id, 0));
      return transition(data, { type: "updateTask", id: t.id, patch }, now);
    }
    case "reviewDelivered": {
      const t = data.tasks.find((t) => t.id === action.id);
      if (!t || !action.delivery?.head) return data;
      const patch = { delivery: action.delivery };
      if (t.id === data.currentId && data.timer.phase === "focus")
        data = transition(data, { type: "pause", silent: true }, now);
      if (t.cycle && !t.cycle.closedAt) {
        const spent = focusAt(data, t.id, liveFocusSeconds(data, now));
        patch.cycle = moveCycle(
          moveCycle(t.cycle, "push", now, spent),
          "delivered",
          now,
          spent,
        );
      }
      return transition(data, { type: "updateTask", id: t.id, patch }, now);
    }
    case "reviewCi": {
      const t = data.tasks.find((t) => t.id === action.id);
      if (!t?.delivery || t.delivery.head !== action.head) return data;
      return transition(
        data,
        {
          type: "updateTask",
          id: t.id,
          patch: { delivery: { ...t.delivery, ci: action.ci } },
        },
        now,
      );
    }
    case "cycleStage": {
      const task = current();
      if (!task || task.done || task.id !== action.id) return data;
      const focus = focusAt(data, task.id, liveFocusSeconds(data, now));
      const cycle = moveCycle(task.cycle, action.stage, now, focus);
      if (cycle === task.cycle) return data;
      if (
        (action.stage === "waiting" || action.stage === "delivered") &&
        data.timer.phase === "focus"
      )
        data = transition(data, { type: "pause", silent: true }, now);
      return transition(
        data,
        { type: "updateTask", id: task.id, patch: { cycle } },
        now,
      );
    }
    case "reviewWaiting": {
      const target = data.tasks.find((t) => t.id === action.id && !t.done);
      if (
        !target ||
        (!isWaiting(target) && target.cycle?.entries.at(-1)?.stage !== "ready")
      )
        return data;
      data = transition(data, { type: "select", id: action.id }, now);
      if (data.timer.phase === "break")
        data = transition(data, { type: "endBreak" }, now);
      return transition(data, { type: "start" }, now);
    }
    case "start": {
      if (!current() || current().done || data.timer.running) return data;
      if (
        isWaiting(current()) ||
        current().cycle?.entries.at(-1)?.stage === "ready"
      )
        data = transition(
          data,
          { type: "cycleStage", id: data.currentId, stage: "code" },
          now,
        );
      const reset = data.timer.phase !== "focus";
      return {
        ...data,
        timer: {
          ...(reset ? emptyTimer() : data.timer),
          phase: "focus",
          running: true,
          startedAt: now,
          hasStarted: true,
          duration:
            reset || !data.timer.hasStarted
              ? data.settings.focusMinutes * 60
              : data.timer.duration,
        },
      };
    }
    case "pause": {
      if (!data.timer.running) return data;
      data = recordSpan(data, now);
      data = releaseBreakReminders(data, now);
      return {
        ...data,
        timer: {
          ...data.timer,
          elapsed: timerElapsed(data, now),
          running: false,
          startedAt: null,
        },
        pauses:
          !action.silent && data.timer.phase === "focus"
            ? [
                {
                  time: nowHM(new Date(now)),
                  reason: action.reason || "暫停",
                  task: current()?.title || "",
                },
                ...data.pauses,
              ]
            : data.pauses,
      };
    }
    case "reason":
      return {
        ...data,
        pauses: data.pauses.map((p, i) =>
          i === 0 ? { ...p, reason: action.reason } : p,
        ),
      };
    case "defer": {
      const task = data.tasks.find((t) => t.id === action.id && !t.done);
      if (!task || !Number.isFinite(action.until) || action.until <= now)
        return data;
      const aiAt = isWaiting(task) ? task.cycle.entries.at(-1).at : null;
      const active = task.id === data.currentId && aiAt == null;
      if (active) data = commitFocus(data, now);
      const tasks = data.tasks.map((t) =>
        t.id === action.id
          ? {
              ...t,
              later: {
                until: action.until,
                person: action.person?.trim(),
                aiAt,
              },
            }
          : t,
      );
      return {
        ...data,
        tasks,
        ...(active
          ? {
              currentId: nextTaskId({ ...data, tasks }, now),
              timer: data.timer.phase === "focus" ? emptyTimer() : data.timer,
            }
          : {}),
      };
    }
    case "select": {
      if (
        action.id === data.currentId ||
        !data.tasks.some((t) => t.id === action.id && !t.done)
      )
        return data;
      data = releaseBreakReminders(commitFocus(data, now), now);
      return {
        ...data,
        currentId: action.id,
        timer: emptyTimer(),
        tasks: data.tasks.map((t) =>
          t.id === action.id && t.later && !isWaiting(t)
            ? { ...t, later: null }
            : t,
        ),
      };
    }
    case "mode": {
      if (action.mode === data.mode) return data;
      data = releaseBreakReminders(commitFocus(data, now), now);
      return { ...data, mode: action.mode, timer: emptyTimer() };
    }
    case "break": {
      data = releaseBreakReminders(commitFocus(data, now), now);
      return {
        ...data,
        timer: {
          phase: "break",
          running: true,
          startedAt: now,
          elapsed: 0,
          duration: data.settings.breakMinutes * 60,
        },
      };
    }
    case "resumeBreak":
      return data.timer.phase === "break" && !data.timer.running
        ? { ...data, timer: { ...data.timer, running: true, startedAt: now } }
        : data;
    case "endBreak":
      return { ...data, timer: emptyTimer() };
    case "complete": {
      const wasCurrent = action.id === data.currentId;
      if (wasCurrent) data = releaseBreakReminders(commitFocus(data, now), now);
      const tasks = data.tasks.map((t) =>
        t.id === action.id
          ? {
              ...t,
              done: true,
              completedAt: now,
              ...(t.cycle
                ? { cycle: finishCycle(t.cycle, now, focusAt(data, t.id, 0)) }
                : {}),
              summary: action.summary ?? t.summary,
              adjust: action.adjust ?? t.adjust,
            }
          : t,
      );
      return {
        ...data,
        tasks,
        ...(wasCurrent
          ? {
              timer: emptyTimer(),
              currentId: nextTaskId({ ...data, tasks }, now),
            }
          : {}),
      };
    }
    case "reopen":
      return {
        ...data,
        tasks: data.tasks.map((t) =>
          t.id === action.id ? { ...t, done: false, completedAt: null } : t,
        ),
        currentId: data.currentId ?? action.id,
      };
    case "addTask": {
      if (!action.title.trim()) return data;
      const task = {
        ...planningFields(action),
        createdAt: now,
        completedAt: null,
        notifiedAt: null,
        sourceIdeaId: action.sourceIdeaId ?? null,
        session: action.session ?? null,
        artifacts: action.artifacts ?? [],
        id: newId(),
        title: action.title.trim(),
        project: action.project || "未分類",
        estimateMin: Math.min(480, positive(action.estimateMin, 25)),
        done: false,
        totalSec: 0,
        note: "",
        steps: action.steps || [],
      };
      return {
        ...data,
        ...registerOptions(data, task),
        tasks: [...data.tasks, task],
        currentId: data.currentId ?? task.id,
      };
    }
    case "updateTask":
      return {
        ...data,
        ...registerOptions(data, action.patch),
        tasks: data.tasks.map((t) =>
          t.id === action.id ? updateSchedule(t, action.patch) : t,
        ),
      };
    case "taskDismiss":
    case "taskSnooze":
    case "taskNotified": {
      const ids = new Set(action.ids ?? [action.id]);
      const patch =
        action.type === "taskDismiss"
          ? { dismissedAt: now, remindAt: null, notifiedAt: null }
          : action.type === "taskSnooze"
            ? { dismissedAt: null, remindAt: now + 600000, notifiedAt: null }
            : { notifiedAt: now };
      return {
        ...data,
        tasks: data.tasks.map((task) =>
          !ids.has(task.id)
            ? task
            : dueFollow(task, now)
              ? {
                  ...task,
                  ...(action.type === "taskDismiss" &&
                  dueItems([task], now).length
                    ? patch
                    : {}),
                  later: {
                    ...dueFollow(task, now),
                    ...(action.type === "taskSnooze"
                      ? { alertAt: now + 600000, notifiedAt: null }
                      : action.type === "taskNotified"
                        ? { notifiedAt: now }
                        : { dismissedAt: now }),
                  },
                }
              : { ...task, ...patch },
        ),
      };
    }
    case "moveTask": {
      const tasks = [...data.tasks];
      const from = tasks.findIndex((t) => t.id === action.id);
      const to =
        action.otherId != null
          ? tasks.findIndex((t) => t.id === action.otherId)
          : from + action.direction;
      if (from < 0 || !Number.isInteger(to) || to < 0 || to >= tasks.length)
        return data;
      [tasks[from], tasks[to]] = [tasks[to], tasks[from]];
      return { ...data, tasks };
    }
    case "capture":
      return {
        ...data,
        ...registerOptions(data, action.idea),
        ideas: [action.idea, ...data.ideas],
      };
    case "ideaDone":
      return {
        ...data,
        ideas: data.ideas.map((i) =>
          i.id === action.id
            ? { ...i, done: !i.done, completedAt: i.done ? null : now }
            : i,
        ),
      };
    case "ideaRemove":
      return { ...data, ideas: data.ideas.filter((i) => i.id !== action.id) };
    case "ideaDismiss":
      return {
        ...data,
        ideas: data.ideas.map((i) =>
          i.id === action.id
            ? {
                ...i,
                reminder: "none",
                dismissedAt: now,
                readyAt: null,
                remindAt: null,
                notifiedAt: null,
              }
            : i,
        ),
      };
    case "ideaSnooze":
      return {
        ...data,
        ideas: data.ideas.map((i) =>
          i.id === action.id
            ? {
                ...i,
                reminder: "time",
                dismissedAt: null,
                remindAt: now + 10 * 60000,
                readyAt: null,
                notifiedAt: null,
              }
            : i,
        ),
      };
    case "ideaSchedule": {
      const patch = action.patch ?? action;
      return {
        ...data,
        ...registerOptions(data, patch),
        ideas: data.ideas.map((i) =>
          i.id === action.id
            ? updateSchedule(i, {
                ...planningFields({ ...i, ...patch }),
                project: patch.project ?? i.project,
                text: patch.text ?? i.text,
                reminder: patch.reminder,
                readyAt: patch.readyAt,
              })
            : i,
        ),
      };
    }
    case "notified":
      return {
        ...data,
        ideas: data.ideas.map((i) =>
          action.ids.includes(i.id) ? { ...i, notifiedAt: now } : i,
        ),
      };
    case "promote": {
      const idea = data.ideas.find((i) => i.id === action.id);
      if (!idea || idea.done) return data;
      data = transition(
        data,
        {
          type: "addTask",
          title: idea.text,
          project: idea.project || "未分類",
          ...planningFields(idea),
          sourceIdeaId: idea.id,
          steps: action.steps ?? idea.steps,
          session: action.session ?? idea.session,
          artifacts: action.artifacts ?? idea.artifacts,
        },
        now,
      );
      return {
        ...data,
        ideas: data.ideas.map((i) =>
          i.id === idea.id ? { ...i, done: true, completedAt: now } : i,
        ),
      };
    }
    case "renameProject":
    case "removeProject":
    case "renameKind":
    case "removeKind": {
      const project = action.type.endsWith("Project");
      const field = project ? "project" : "kind";
      const list = project ? "projects" : "kinds";
      const removing = action.type.startsWith("remove");
      const old = removing ? action.name : action.oldName;
      const name = removing
        ? project
          ? "未分類"
          : "工作"
        : action.name.trim();
      if (
        !data[list].includes(old) ||
        (project ? old === "未分類" : DEFAULT_KINDS.includes(old)) ||
        !name ||
        (!removing && data[list].includes(name))
      )
        return data;
      const settings = { ...data.settings };
      if (project) {
        for (const key of ["boardPins", "boardFolded"]) {
          const names = settings[key];
          if (Array.isArray(names))
            settings[key] = removing
              ? names.filter((p) => p !== old)
              : names.map((p) => (p === old ? name : p));
        }
      }
      const projectRepos = { ...data.projectRepos };
      if (project && Object.hasOwn(projectRepos, old)) {
        if (!removing)
          Object.defineProperty(projectRepos, name, {
            value: projectRepos[old],
            enumerable: true,
            configurable: true,
            writable: true,
          });
        delete projectRepos[old];
      }
      const update = (item) =>
        item[field] === old ? { ...item, [field]: name } : item;
      return {
        ...data,
        [list]: removing
          ? data[list].filter((v) => v !== old)
          : data[list].map((v) => (v === old ? name : v)),
        tasks: data.tasks.map(update),
        ideas: data.ideas.map(update),
        ...(project
          ? {
              settings,
              projectRepos,
              // Reports retain the original project name even as board groups move.
              history: data.history.map((day) =>
                !day.tasks
                  ? day
                  : {
                      ...day,
                      tasks: day.tasks.map((task) =>
                        (task.boardProject ?? task.project) === old
                          ? { ...task, boardProject: name }
                          : task,
                      ),
                    },
              ),
              documents: data.documents.map(update),
              newTaskProj: data.newTaskProj === old ? name : data.newTaskProj,
            }
          : {}),
      };
    }
    case "settings":
      return { ...data, settings: { ...data.settings, ...action.patch } };
    case "patch":
      return { ...data, ...action.patch };
    default:
      return data;
  }
}
