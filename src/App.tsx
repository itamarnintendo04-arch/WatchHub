import { Suspense, lazy, useEffect } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Board from './pages/Board';
import Discover from './pages/Discover';
import Search from './pages/Search';
import Detail from './pages/Detail';
import Addons from './pages/Addons';
import Library from './pages/Library';
import Settings from './pages/Settings';
import Account from './pages/Account';
import AppLogin from './pages/AppLogin';
import { refreshAll } from './addons/registry';
import { useSettings } from './store/settings';
import { Spinner } from './components/Notice';

const Player = lazy(() => import('./pages/Player'));

export default function App() {
  const { uiLanguage } = useSettings();

  useEffect(() => {
    refreshAll().catch(console.error);
  }, []);

  useEffect(() => {
    document.documentElement.lang = uiLanguage;
    document.documentElement.dir = uiLanguage === 'he' ? 'rtl' : 'ltr';
  }, [uiLanguage]);

  // HashRouter: works on the web, inside Capacitor (Android/iOS/TV) and Electron (file://).
  return (
    <HashRouter>
      <Routes>
        <Route
          path="/player"
          element={
            <Suspense fallback={<Spinner />}>
              <Player />
            </Suspense>
          }
        />
        <Route path="/app-login" element={<AppLogin />} />
        <Route element={<Layout />}>
          <Route path="/" element={<Board />} />
          <Route path="/discover/:type?" element={<Discover />} />
          <Route path="/search" element={<Search />} />
          <Route path="/detail/:type/:id" element={<Detail />} />
          <Route path="/library" element={<Library />} />
          <Route path="/addons" element={<Addons />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<Board />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
