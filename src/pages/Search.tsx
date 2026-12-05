import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchCatalog, searchCatalogs, useAddons, type CatalogRef } from '../addons/registry';
import type { MetaPreview } from '../addons/types';
import MetaCard from '../components/MetaCard';
import { Message, Spinner } from '../components/Notice';
import { useT } from '../i18n';

interface Result {
  cref: CatalogRef;
  metas: MetaPreview[] | null;
}

export default function Search() {
  const t = useT();
  const addons = useAddons();
  const [qs, setQs] = useSearchParams();
  const q = qs.get('q') ?? '';
  const [input, setInput] = useState(q);
  const [results, setResults] = useState<Result[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setInput(q), [q]);

  useEffect(() => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    let alive = true;
    const refs = searchCatalogs(addons.filter((a) => a.enabled));
    const state: Result[] = refs.map((cref) => ({ cref, metas: null }));
    setResults([...state]);
    refs.forEach((cref, i) =>
      fetchCatalog(cref, { search: q.trim() })
        .catch(() => [])
        .then((metas) => {
          state[i] = { cref, metas };
          if (alive) setResults([...state]);
        }),
    );
    return () => {
      alive = false;
    };
  }, [q, addons]);

  useEffect(() => {
    const id = setTimeout(() => {
      if (input !== q) setQs(input ? { q: input } : {}, { replace: true });
    }, 500);
    return () => clearTimeout(id);
  }, [input]); // eslint-disable-line react-hooks/exhaustive-deps

  const pending = results.some((r) => r.metas === null);
  const nonEmpty = results.filter((r) => r.metas && r.metas.length > 0);

  return (
    <div className="page">
      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          setQs(input ? { q: input } : {});
        }}
      >
        <input
          ref={inputRef}
          type="search"
          value={input}
          placeholder={t('searchPlaceholder')}
          onChange={(e) => setInput(e.target.value)}
        />
      </form>
      {nonEmpty.map(({ cref, metas }) => (
        <section className="row" key={cref.key}>
          <div className="row-head">
            <h2>
              {t(cref.catalog.type)} – {cref.catalog.name ?? cref.catalog.id}
            </h2>
            <span className="row-addon">{cref.addon.manifest.name}</span>
          </div>
          <div className="row-items">
            {metas!.map((m) => (
              <MetaCard key={m.id} meta={m} addonUrl={cref.addon.transportUrl} />
            ))}
          </div>
        </section>
      ))}
      {pending && <Spinner />}
      {q && !pending && nonEmpty.length === 0 && <Message>{t('noResults')}</Message>}
    </div>
  );
}
