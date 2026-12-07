import { loadConfig } from './config.js';
import { wire } from './container.js';
import { buildApp } from './http/server.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const wiring = await wire(config);
  const app = await buildApp({
    config,
    service: wiring.service,
    catalog: wiring.catalog,
    tokens: wiring.tokens,
    rateLimiter: wiring.rateLimiter,
    store: wiring.store,
    logger: wiring.logger,
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    wiring.logger.info('Apagando servicio', { signal });
    const timer = setTimeout(() => {
      wiring.logger.error('Timeout en el apagado; forzando salida');
      process.exit(1);
    }, config.shutdownTimeoutMs);
    timer.unref();

    try {
      // 1) Dejar de aceptar conexiones y esperar a las peticiones en curso.
      await app.close();
      // 2) Cerrar las conexiones con el almacén.
      await wiring.close();
      wiring.logger.info('Apagado completado');
      process.exit(0);
    } catch (error) {
      wiring.logger.error('Error durante el apagado', { error: String(error) });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    wiring.logger.error('Promesa rechazada sin manejar', { reason: String(reason) });
  });

  await app.listen({ port: config.port, host: config.host });
  wiring.logger.info('Servicio de carrito listo', {
    port: config.port,
    store: config.store,
    env: config.nodeEnv,
  });
}

main().catch((error: unknown) => {
  process.stderr.write(`Error al arrancar: ${String(error)}\n`);
  process.exit(1);
});
