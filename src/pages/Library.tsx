import { useState } from 'react';
import MetaCard from '../components/MetaCard';
import { Message } from '../components/Notice';
import { useT } from '../i18n';
import { useLibrary } from '../store/library';

export default function Library() {
  const t = useT();
  const lib = useLibrary();
  const [type, setType] = useState('');
  const items = Object.values(lib)
    .filter((i) => i.inLibrary)
    .sort((a, b) => b.addedAt - a.addedAt);
  const types = [...new Set(items.map((i) => i.meta.type))];
  const shown = items.filter((i) => !type || i.meta.type === type);
  return (
    <div className="page">
      <h1>{t('library')}</h1>
      {types.length > 1 && (
        <div className="chips">
          <button className={`chip ${type === '' ? 'active' : ''}`} onClick={() => setType('')}>
            {t('all')}
          </button>
          {types.map((ty) => (
            <button key={ty} className={`chip ${type === ty ? 'active' : ''}`} onClick={() => setType(ty)}>
              {t(ty)}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <Message>{t('emptyLibrary')}</Message>
      ) : (
        <div className="grid">
          {shown.map((i) => (
            <MetaCard key={i.meta.id} meta={i.meta} />
          ))}
        </div>
      )}
    </div>
  );
}
