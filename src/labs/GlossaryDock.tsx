import { useEffect, useMemo, useRef, useState } from "react";
import { searchGlossary, type GlossaryEntry } from "../course/glossary.ts";
import { loadGlossary } from "../content/packs.ts";

type LoadState = "idle" | "loading" | "ready" | "error";

/** 常驻的术语 / 符号查询：任何页面右下角都能点开，不必离开当前屏幕。 */
export function GlossaryDock() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<GlossaryEntry[]>([]);
  const [state, setState] = useState<LoadState>("idle");
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const startLoad = () => {
    setState("loading");
    setError("");
    loadGlossary()
      .then((list) => {
        setEntries(list);
        setState("ready");
      })
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : String(cause));
        setState("error");
      });
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const hits = useMemo(() => {
    if (state !== "ready") return [];
    return searchGlossary(entries, query, query.trim() ? 20 : 40);
  }, [entries, query, state]);

  const current = useMemo(
    () => entries.find((entry) => entry.term === picked) ?? hits[0],
    [entries, hits, picked],
  );

  const pick = (entry: GlossaryEntry) => {
    setPicked(entry.term);
  };

  return (
    <div className="glossary-dock">
      <button
        type="button"
        className="glossary-toggle"
        aria-expanded={open}
        aria-label="查术语和符号"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (state === "idle" && next) startLoad();
        }}
      >
        术语·符号
      </button>
      {open ? (
        <section className="glossary-panel" aria-label="术语和符号查询">
          <header className="glossary-head">
            <div>
              <strong>术语 / 符号随手查</strong>
              <span>不离开当前屏幕，查完直接跳过去</span>
            </div>
            <button type="button" className="glossary-close" aria-label="收起" onClick={() => setOpen(false)}>
              ×
            </button>
          </header>
          <input
            ref={inputRef}
            className="glossary-input"
            type="search"
            value={query}
            placeholder="输入中文名、英文名或符号，如 群时延 / DFT / H(jω)"
            aria-label="搜索术语或符号"
            onChange={(event) => {
              setQuery(event.target.value);
              setPicked("");
            }}
          />
          {state === "loading" ? <p className="glossary-state">正在读术语表……</p> : null}
          {state === "error" ? (
            <p className="glossary-state is-error">
              术语表读不出来：{error}
              <button type="button" className="glossary-retry" onClick={startLoad}>
                重试
              </button>
            </p>
          ) : null}
          {state === "ready" ? (
            <>
              <ul className="glossary-list">
                {hits.map((entry) => (
                  <li key={entry.term}>
                    <button
                      type="button"
                      className={`glossary-hit${current?.term === entry.term ? " is-active" : ""}`}
                      onClick={() => pick(entry)}
                    >
                      <span className="glossary-hit-term">{entry.term}</span>
                      {entry.symbol ? <span className="glossary-hit-symbol">{entry.symbol}</span> : null}
                    </button>
                  </li>
                ))}
                {hits.length === 0 ? <li className="glossary-empty">没找到。换个说法，或者点下面全站搜索。</li> : null}
              </ul>
              {current ? (
                <article className="glossary-card">
                  <h3>
                    {current.term}
                    {current.en ? <small>{current.en}</small> : null}
                  </h3>
                  {current.symbol ? <p className="glossary-formula">{current.symbol}</p> : null}
                  <p className="glossary-def">{current.def}</p>
                  <p className="glossary-meta">{current.course}</p>
                  <div className="glossary-actions">
                    <a href={`#/search?q=${encodeURIComponent(current.term)}`}>搜全站屏幕 →</a>
                    <a href={`#/pack?id=${encodeURIComponent(current.pack)}`}>打开这门课包 →</a>
                  </div>
                </article>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
