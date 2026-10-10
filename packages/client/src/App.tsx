import { GameScreen } from './screens/GameScreen';
import { Home } from './screens/Home';
import { Lobby } from './screens/Lobby';
import { useConnection } from './useConnection';

export function App() {
  const conn = useConnection();
  return (
    <>
      {!conn.room ? <Home onJoin={conn.join} /> : !conn.game ? <Lobby conn={conn} /> : <GameScreen conn={conn} />}
      {conn.notice && (
        <div className="toast" role="alert">
          {conn.notice}
        </div>
      )}
    </>
  );
}
