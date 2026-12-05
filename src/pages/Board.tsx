import { browsableCatalogs, useAddons } from '../addons/registry';
import CatalogRow from '../components/CatalogRow';
import MetaCard from '../components/MetaCard';
import { Message, TmdbKeyNotice } from '../components/Notice';
import { useT } from '../i18n';
import { useLibrary } from '../store/library';

export default function Board() {
  const t = useT();
  const addons = useAddons();
  const library = useLibrary();
  const catalogs = browsableCatalogs(addons.filter((a) => a.enabled));
  const continueWatching = Object.values(library)
    .filter((i) => i.progress)
    .sort((a, b) => b.progress!.updatedAt - a.progress!.updatedAt);

  return (
    <div className="page">
      <TmdbKeyNotice />
      {continueWatching.length > 0 && (
        <section className="row">
          <div className="row-head">
            <h2>{t('continueWatching')}</h2>
          </div>
          <div className="row-items">
            {continueWatching.map((i) => (
              <MetaCard
                key={i.meta.id}
                meta={i.meta}
                progress={i.progress!.duration ? i.progress!.time / i.progress!.duration : 0}
                subtitle={i.progress!.label}
              />
            ))}
          </div>
        </section>
      )}
      {catalogs.map((c) => (
        <CatalogRow key={c.key} cref={c} />
      ))}
      {catalogs.length === 0 && <Message>{t('emptyBoard')}</Message>}
    </div>
  );
}
