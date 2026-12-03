import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import { App } from './App';
import { loadSql } from './engine/sim/sql';
import './styles.css';

const root = createRoot(document.getElementById('root')!);
root.render(<div className="boot">Loading the SQLite engine…</div>);

loadSql(wasmUrl)
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((e) => root.render(<div className="boot error">Could not load SQLite (sql.js): {String(e)}</div>));
