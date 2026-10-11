import asyncApi, { type AsyncApiProps } from '@asyncapi/react-component';
import '@asyncapi/react-component/styles/default.min.css';
import type { ComponentType } from 'react';
import './swagger-asyncapi.css';

// workaround: the package's types describe its CommonJS build, while Vite loads its ES
// module, whose default export is the component itself.
const AsyncApiComponent = asyncApi as unknown as ComponentType<AsyncApiProps>;

/** The AsyncAPI React component with operations and messages only. */
export default function AsyncApiView({ source }: { source: string }) {
  return (
    <div className="sa-asyncapi">
      <AsyncApiComponent
        schema={source}
        config={{
          show: {
            sidebar: false,
            info: false,
            servers: false,
            operations: true,
            messages: true,
            schemas: false,
            errors: true,
          },
        }}
      />
    </div>
  );
}
