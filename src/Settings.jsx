import React, { useState } from "react";
import { ModelSettings } from "./Assistant.jsx";
export function ProjectManager({ data, send }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return (
    <>
      <p className="help">移除專案時，任務會保留在「未分類」。</p>
      <div className="project-list">
        {data.projects.map((project) => (
          <ProjectRow
            key={project}
            project={project}
            projects={data.projects}
            send={send}
          />
        ))}
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          const value = name.trim();
          if (!value) return;
          if (data.projects.includes(value)) {
            setError("已經有這個專案了。");
            return;
          }
          send({
            type: "patch",
            patch: { projects: [...data.projects, value], newTaskProj: value },
          });
          setName("");
          setError("");
        }}
      >
        <label className="grow">
          新增專案
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            required
          />
        </label>
        <button className="secondary" disabled={!name.trim()}>
          新增
        </button>
      </form>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </>
  );
}
function ProjectRow({ project, projects, send }) {
  const [name, setName] = useState(project);
  const invalid =
    !name.trim() || (name.trim() !== project && projects.includes(name.trim()));
  return (
    <div className="project-row">
      <input
        aria-label={`專案名稱：${project}`}
        value={name}
        disabled={project === "未分類"}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      {project !== "未分類" && (
        <>
          <button
            className="text-button"
            disabled={invalid || name === project}
            onClick={() =>
              send({ type: "renameProject", oldName: project, name })
            }
          >
            儲存
          </button>
          <button
            className="text-button"
            onClick={() => send({ type: "removeProject", name: project })}
          >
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
      <ModelSettings data={data} send={send} />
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
