import { handleContact } from '../../server/forms';

export const prerender = false;

export function POST({ request }: { request: Request }): Promise<Response> {
  return handleContact(request);
}
