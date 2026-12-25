// ROUTES에서 OpenAPI 3.1 문서를 만듭니다. 파이썬·엑셀 등에서 이 문서로 클라이언트를 만들 수 있습니다.
import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../../site/js/quant/index.js';
import { ROUTES } from './service.mjs';

export const PREFIX = '/api/v1';

export function openapi({ server = 'http://127.0.0.1:6901' } = {}) {
  const error = { description: '입력이 틀렸거나 자료가 없음', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };
  return {
    openapi: '3.1.0',
    info: { title: 'QuantScholar API', version: VERSION, description: '공개 데이터와 퀀트 엔진을 표준 모델로 내보내는 로컬 API. 투자 권유가 아닙니다.', license: { name: 'Apache-2.0', identifier: 'Apache-2.0' } },
    servers: [{ url: server }],
    paths: Object.fromEntries(
      ROUTES.map((r) => [
        PREFIX + r.path,
        {
          get: {
            operationId: r.tool,
            tags: [r.tag],
            summary: r.summary,
            parameters: Object.entries(r.params ?? {}).map(([name, { description, ...schema }]) => ({ name, in: 'query', required: r.required?.includes(name) ?? false, description, schema })),
            responses: { 200: { description: '정상', content: { 'application/json': { schema: {} } } }, 404: error, 422: error }
          }
        }
      ])
    ),
    components: { schemas: { Error: { type: 'object', properties: { error: { type: 'string' } }, required: ['error'] } } }
  };
}

// node src/api/openapi.mjs → site/openapi.json (개발자 탭이 읽습니다)
export const OPENAPI_FILE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'site', 'openapi.json');
export const openapiText = () => `${JSON.stringify(openapi(), null, 1)}\n`;
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await writeFile(OPENAPI_FILE, openapiText());
