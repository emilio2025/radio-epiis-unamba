import { json } from '../../../lib/http';
export const GET = ({ locals }: any) => json({ usuario: locals.usuario });
