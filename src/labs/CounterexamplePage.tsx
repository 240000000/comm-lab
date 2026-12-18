import { useEffect, useMemo, useState } from "react";
import { counterexamples, type CounterexampleRow } from "../content/counterexamples.ts";
import { loadAllPacks } from "../content/packs.ts";
import type { CoursePack } from "../content/schema.ts";

const screenHref = (pack: string, point: string): string =>
  `#/pack?id=${encodeURIComponent(pack)}&point=${encodeURIComponent(point)}`;

export function CounterexamplePage() {
  const [packs, setPacks] = useState<CoursePack[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [failedCount, setFailedCount] = useState(0);
  const [only, setOnly] = useState("all");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    loadAllPacks()
      .then(({ packs: loaded, failed: missing }) => {
        if (!alive) return;
        setFailed(loaded.length === 0);
        setFailedCount(missing.length);
        setPacks(loaded);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [reload]);

  const rows = useMemo(() => (packs ? counterexamples(packs) : []), [packs]);
  const shown = useMemo<CounterexampleRow[]>(
    () => (only === "all" ? rows : rows.filter((row) => row.pack === only)),
    [rows, only],
  );

  return (
    <main className="lab course counter-page">
      <p className="lede">
        <a href="#/">← 首页</a> · 反例索引
      </p>
      <h1>反例索引</h1>
      <p className="lede">
        {failed
          ? "没读到课程包。"
          : packs
            ? `${rows.length} 屏全部带反例档：把参数拖到预设的一组值，读数或曲线会当场变红。这一页把「拆掉哪个前提、红了哪行、哪一周课后能用」提前列出来，不必一个个拖。`
            : "正在读课程包……"}
        {failed ? (
          <button type="button" className="course-btn" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        ) : null}
      </p>
      {failedCount > 0 && packs ? (
        <p className="load-warning">
          有 {failedCount} 个课包暂时没读出来，索引可能少几屏。
          <button type="button" className="course-btn ghost" onClick={() => setReload((n) => n + 1)}>
            重试
          </button>
        </p>
      ) : null}

      {packs && rows.length > 0 ? (
        <>
          <div className="counter-filter">
            <label htmlFor="counter-pack">按课程筛</label>
            <select id="counter-pack" value={only} onChange={(event) => setOnly(event.target.value)}>
              <option value="all">全部 {rows.length} 屏</option>
              {[...new Map(rows.map((row) => [row.pack, row.packTitle])).entries()].map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
            <span className="counter-count">
              当前 {shown.length} 屏
            </span>
          </div>

          <table className="counter-table">
            <thead>
              <tr>
                <th>屏</th>
                <th>拆掉的前提</th>
                <th>会红的行</th>
                <th>排课</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={`${row.pack}#${row.point}`}>
                  <td>
                    <a href={screenHref(row.pack, row.point)}>{row.title}</a>
                    <span className="counter-meta">
                      {row.packTitle} · 第 {row.no} 屏
                    </span>
                  </td>
                  <td>
                    <code>{row.premise}</code>
                    <span className="counter-meta">{row.note}</span>
                  </td>
                  <td>{row.red.join("、")}</td>
                  <td>
                    {row.week ? (
                      <>
                        {row.week}
                        <span className="counter-meta">{row.homework}</span>
                      </>
                    ) : (
                      <span className="counter-meta">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </main>
  );
}
