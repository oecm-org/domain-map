import SwaggerUI from 'swagger-ui-react';
import 'swagger-ui-react/swagger-ui.css';
import './swagger-asyncapi.css';

/** Swagger UI, reduced to one operation, with requests to servers disabled. */
export default function SwaggerView({ spec }: { spec: Record<string, unknown> }) {
  return (
    <div className="sa-swagger">
      <SwaggerUI
        spec={spec}
        docExpansion="full"
        deepLinking={false}
        supportedSubmitMethods={[]}
        tryItOutEnabled={false}
        defaultModelsExpandDepth={-1}
        defaultModelExpandDepth={5}
        defaultModelRendering="model"
        displayOperationId
      />
    </div>
  );
}
