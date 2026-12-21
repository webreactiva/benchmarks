// Solo para desarrollo: en producción los tokens los emite el servicio de identidad.
import { SignJWT } from 'jose';
import { jwtSecret } from './config.ts';

console.log(
  await new SignJWT()
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(process.argv[2] ?? 'demo')
    .setExpirationTime('8h')
    .sign(jwtSecret()),
);
