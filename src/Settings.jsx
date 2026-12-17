import { SceneryPicker } from "./Scenery.jsx";
import { AzureSettings } from "./Azure.jsx";
import React, { useState } from "react";
import { ModelSettings, Connections } from "./Assistant.jsx";
import { DEFAULT_KINDS } from "./model.js";

export function ProjectManager({ data, send }) {
  const [project, setProject] = useState(true);
  const label = project ? "專案" : "類別";
  const list = project ? "projects" : "kinds";
  const [name, setName] = useState("");
  const value = name.trim();
  const duplicate = data[list].includes(value);
  return (
    <>
      <div className="segmented">
        {["專案", "類別"].map((v) => (
          <button
            key={v}
            className={v === label ? "selected" : ""}
            aria-pressed={v === label}
            onClick={() => {
              setProject(v === "專案");
              setName("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!value || duplicate) return;
          send({
            type: "patch",
            patch: {
              [list]: [...data[list], value],
              ...(project ? { newTaskProj: value } : {}),
            },
          });
          setName("");
        }}
      >
        <label className="grow">
          新增{label}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
          />
        </label>
        <button className="secondary" disabled={!value || duplicate}>
          新增
        </button>
      </form>
      {duplicate && (
        <p className="form-error" role="alert">
          已經有這個{label}了。
        </p>
      )}
      <p className="help">
        {project
          ? "移除專案後，任務、想法和文件會移到「未分類」。"
          : "移除自訂類別後，任務和想法會改為「工作」。"}
        歷史快照保留原名。
      </p>
      <div className="project-list">
        {data[list].map((v) => (
          <OptionRow
            key={label + v}
            {...{ project, label, send }}
            initial={v}
            options={data[list]}
          />
        ))}
      </div>
    </>
  );
}
function OptionRow({ project, label, initial, options, send }) {
  const [name, setName] = useState(initial);
  const [confirm, setConfirm] = useState(false);
  const locked = project
    ? initial === "未分類"
    : DEFAULT_KINDS.includes(initial);
  const invalid = !name.trim() || options.includes(name.trim());
  const field = project ? "Project" : "Kind";
  return (
    <div className="project-row">
      <input
        aria-label={label + "名稱 " + initial}
        value={name}
        disabled={locked || confirm}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      {locked ? (
        <span className="muted">內建</span>
      ) : confirm ? (
        <>
          <button className="text-button" onClick={() => setConfirm(false)}>
            取消
          </button>
          <button
            className="text-button"
            onClick={() => send({ type: "remove" + field, name: initial })}
          >
            確定移除
          </button>
        </>
      ) : (
        <>
          <button
            className="text-button"
            disabled={invalid}
            onClick={() =>
              send({ type: "rename" + field, oldName: initial, name })
            }
          >
            儲存
          </button>
          <button className="text-button" onClick={() => setConfirm(true)}>
            移除
          </button>
        </>
      )}
    </div>
  );
}

export function Backup({ data }) {
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    link.download = "FocusFlow-" + data.activeDate + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <button className="secondary" onClick={download}>
      下載本頁 JSON 備份
    </button>
  );
}

export function Settings({ data, send, notice }) {
  const [permission, setPermission] = useState(() =>
    typeof Notification === "undefined"
      ? "unsupported"
      : Notification.permission,
  );
  const enable = async () => {
    try {
      const value = await Notification.requestPermission();
      setPermission(value);
      send({
        type: "settings",
        patch: { desktopNotifications: value === "granted" },
      });
    } catch {
      notice("這個瀏覽器無法開啟桌面通知，頁面內提醒仍可使用。");
    }
  };
  const update = (patch) => send({ type: "settings", patch });
  return (
    <div className="settings-content">
      <SceneryPicker settings={data.settings} update={update} />
      <Connections />
      <ModelSettings data={data} send={send} />
      <AzureSettings data={data} send={send} />
      <Backup data={data} />
      <div className="form-grid">
        <label>
          每段專注
          <select
            value={data.settings.focusMinutes}
            onChange={(e) => update({ focusMinutes: Number(e.target.value) })}
          >
            {[15, 25, 40, 50, 60].map((n) => (
              <option key={n} value={n}>
                {n} 分鐘
              </option>
            ))}
          </select>
        </label>
        <label>
          休息時間
          <select
            value={data.settings.breakMinutes}
            onChange={(e) => update({ breakMinutes: Number(e.target.value) })}
          >
            {[3, 5, 10, 15].map((n) => (
              <option key={n} value={n}>
                {n} 分鐘
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="help">時間設定從下一段開始套用。</p>
      <label>
        今天可用的專注時間
        <select
          value={data.settings.dailyMinutes}
          onChange={(e) => update({ dailyMinutes: Number(e.target.value) })}
        >
          {[60, 120, 180, 240, 300, 360, 420, 480].map((n) => (
            <option key={n} value={n}>
              {n / 60} 小時
            </option>
          ))}
        </select>
      </label>
      <label>
        預計收工時間（選填）
        <input
          type="time"
          value={data.settings.finishBy || ""}
          onChange={(e) => update({ finishBy: e.target.value })}
        />
      </label>
      <p className="help">
        剩餘專注額度和收工前時間取較短者。留白時只看專注額度。
      </p>
      <label>
        外觀
        <select
          value={data.settings.theme}
          onChange={(e) => update({ theme: e.target.value })}
        >
          <option value="dark">藍黑</option>
          <option value="light">天空藍</option>
        </select>
      </label>
      <label className="checkbox-line">
        <input
          type="checkbox"
          checked={data.settings.quietDuringFocus}
          onChange={(e) => update({ quietDuringFocus: e.target.checked })}
        />
        <span>專注時先收好提醒，休息時再看</span>
      </label>
      <div className="setting-divider">
        <h3>桌面通知</h3>
        <p className="help">
          不播放音效。需保持 FocusFlow
          頁面與本機服務開啟；電腦休眠或瀏覽器節流可能讓通知延後。
        </p>
        {permission === "unsupported" ? (
          <p className="help">這個瀏覽器未提供桌面通知；頁面內提醒仍可使用。</p>
        ) : permission === "denied" ? (
          <p className="help">通知已被封鎖，可以在瀏覽器的網站設定中開啟。</p>
        ) : data.settings.desktopNotifications && permission === "granted" ? (
          <button
            className="secondary"
            onClick={() => update({ desktopNotifications: false })}
          >
            關閉桌面通知
          </button>
        ) : (
          <button className="secondary" onClick={enable}>
            開啟桌面通知
          </button>
        )}
      </div>
      <p className="help">
        快速記下：Ctrl / ⌘ + Shift + K（在 FocusFlow 頁面內）
      </p>
    </div>
  );
}
