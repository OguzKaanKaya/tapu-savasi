import path from 'node:path';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);
// Render/Fly/Railway'de kalıcı diskin bağlandığı klasörü DATA_DIR ile ver.
const dataDir = process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data');
const { httpServer, flush } = createApp({ dataDir });

httpServer.listen(port, () => {
  console.log(`Monopoly sunucusu http://localhost:${port} adresinde çalışıyor (kayıt: ${dataDir})`);
});

// Yeniden başlatmada son durumu diske yaz
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    flush();
    process.exit(0);
  });
}
