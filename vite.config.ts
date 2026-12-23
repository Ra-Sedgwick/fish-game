import { defineConfig, type Plugin } from 'vite';

const LOCAL_ALIAS_HOST = 'fisher-killer.localhost';
const DEV_PORT = 5173;

function localAliasPlugin(): Plugin {
  return {
    name: 'fisher-killer-local-url',
    configureServer(server) {
      const originalPrintUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        originalPrintUrls();
        const port = server.config.server.port ?? DEV_PORT;
        server.config.logger.info(
          `  \x1b[32m➜\x1b[0m  \x1b[1mAlias:\x1b[0m   \x1b[36mhttp://${LOCAL_ALIAS_HOST}:\x1b[1m${port}\x1b[0m\x1b[36m/\x1b[0m`
        );
      };
    },
  };
}

export default defineConfig({
  plugins: [localAliasPlugin()],
  server: {
    host: '127.0.0.1',
    port: DEV_PORT,
    strictPort: true,
    allowedHosts: [LOCAL_ALIAS_HOST, '.localhost'],
    open: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    allowedHosts: [LOCAL_ALIAS_HOST, '.localhost'],
  },
});
