// Prints the OpenAPI document, for packages/api-client's generate script. No database needed.
import { createApp } from './app';

const res: Response = await createApp({ ping: async () => {} }).request('/api/openapi.json');
process.stdout.write(`${JSON.stringify(await res.json(), null, 2)}\n`);
