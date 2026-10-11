// Generated from spec/0.1/dataset.schema.yaml by scripts/build.ts. Do not edit.

/**
 * Stable identifier: lowercase ASCII letters and digits separated by single hyphens. Unique across the whole dataset (flow step IDs are unique within their flow), never changed and never reused.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "id".
 */
export type Id = string;
/**
 * Markdown (CommonMark). Rendered without raw HTML; remote images are not loaded.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "text".
 */
export type Text = string;
/**
 * A date (YYYY-MM-DD) or an RFC 3339 date-time with a time zone.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dateTime".
 */
export type DateTime = string;
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "stringList".
 */
export type StringList = string[];
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "idList".
 */
export type IdList = Id[];
/**
 * Identifiers this object had before a rename, so links and saved views keep working.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "formerIds".
 */
export type FormerIds = Id[];
/**
 * Absolute http(s) or mailto URL. Opened only when a user clicks it; never fetched.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "url".
 */
export type Url = string;
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "step".
 */
export type Step =
  InteractionStep | ActionStep | ChoiceStep | ParallelStep | WaitStep | SubflowStep | EndStep;
/**
 * How a fact is known. documented: stated in documentation. declared: stated in code or configuration. observed: seen in a running system or an export. inferred: deduced, for example by analysis. asserted: stated by a person without further evidence.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "basis".
 */
export type Basis = 'documented' | 'declared' | 'observed' | 'inferred' | 'asserted';

/**
 * A self-contained description of a software system: its components, where they run, how they interact, the business flows they support, their contract documents and data stores, and the evidence behind each fact.
 */
export interface Dataset {
  /**
   * Optional reference to this schema for editor support. Tools never fetch it.
   */
  $schema?: string;
  /**
   * Version of the dataset format (MAJOR.MINOR).
   */
  specVersion: '0.1';
  dataset: DatasetInfo;
  glossary?: GlossaryTerm[];
  domains?: Domain[];
  environments?: Environment[];
  repositories?: Repository[];
  components?: Component[];
  deploymentResources?: DeploymentResource[];
  deployments?: Deployment[];
  interactions?: Interaction[];
  relationships?: Relationship[];
  flows?: Flow[];
  documents?: Document[];
  dataStores?: DataStore[];
  sources?: Source[];
  discoveryRuns?: DiscoveryRun[];
  evidence?: Evidence[];
  contradictions?: Contradiction[];
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "datasetInfo".
 */
export interface DatasetInfo {
  id: Id;
  name: string;
  description?: Text;
  /**
   * Producer-defined revision label, for example a commit hash or a date.
   */
  revision?: string;
  generatedAt?: DateTime;
  generator?: {
    name: string;
    version?: string;
  };
  /**
   * Evidence older than this many days is shown as outdated. Viewers default to 180 days when this is missing.
   */
  staleAfterDays?: number;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "glossaryTerm".
 */
export interface GlossaryTerm {
  id: Id;
  term: string;
  definition: Text;
  synonyms?: StringList;
  relatedIds?: IdList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "domain".
 */
export interface Domain {
  id: Id;
  name: string;
  description?: Text;
  parentId?: Id;
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "environment".
 */
export interface Environment {
  id: Id;
  name: string;
  kind?: 'production' | 'staging' | 'test' | 'development' | 'other';
  description?: Text;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "repository".
 */
export interface Repository {
  id: Id;
  name: string;
  url?: Url;
  defaultBranch?: string;
  description?: Text;
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "component".
 */
export interface Component {
  id: Id;
  /**
   * Human-readable name used as the primary label.
   */
  name: string;
  /**
   * What the component is. Known values: web-client, mobile-client, service, function, job, gateway, data-store, cache, broker, channel, external-system, library, unknown. Other values are allowed and shown as given.
   */
  kind: string;
  /**
   * One sentence about what the component is for, shown next to its name.
   */
  purpose?: string;
  description?: Text;
  responsibilities?: StringList;
  technology?: Technology;
  domainId?: Id;
  parentId?: Id;
  repositoryIds?: IdList;
  aliases?: StringList;
  codenames?: StringList;
  infrastructureIds?: StringList;
  /**
   * unresolved marks a dependency that is known to exist but could not be identified.
   */
  resolution?: 'resolved' | 'unresolved';
  /**
   * What is known about an unresolved component, for example a host pattern.
   */
  resolutionHint?: string;
  documentation?: DocTarget[];
  links?: Link[];
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "technology".
 */
export interface Technology {
  language?: string;
  runtime?: string;
  framework?: string;
  /**
   * A product or managed service, for example a database engine or a broker.
   */
  product?: string;
  version?: string;
}
/**
 * Points at a document, or at one operation, message or fragment inside it. Use at most one of: operationId, method with path, channel (optionally with message), pointer.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "docTarget".
 */
export interface DocTarget {
  documentId: Id;
  /**
   * OpenAPI operationId, or AsyncAPI operation ID (3.x key, 2.x operationId).
   */
  operationId?: string;
  /**
   * OpenAPI HTTP method, together with path.
   */
  method?: 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch' | 'trace' | 'query';
  /**
   * OpenAPI path template, together with method.
   */
  path?: string;
  /**
   * AsyncAPI channel (3.x channel key, 2.x channel name).
   */
  channel?: string;
  /**
   * AsyncAPI message key within the channel; requires channel.
   */
  message?: string;
  /**
   * JSON Pointer into the document, for example /components/schemas/Order.
   */
  pointer?: string;
  /**
   * A name for the target, shown to readers. In formats without the locators above, such as protobuf or Markdown, it names the place, for example a gRPC method.
   */
  label?: string;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "link".
 */
export interface Link {
  label: string;
  url: Url;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "deploymentResource".
 */
export interface DeploymentResource {
  id: Id;
  name: string;
  /**
   * Known values: cloud-account, region, network, datacenter, cluster, namespace, workload, function, vm, host, managed-database, managed-queue, bucket, other.
   */
  kind: string;
  /**
   * Who operates the resource, for example aws, azure, gcp or on-premise.
   */
  provider?: string;
  parentId?: Id;
  environmentId?: Id;
  description?: Text;
  infrastructureIds?: StringList;
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "deployment".
 */
export interface Deployment {
  id: Id;
  componentId: Id;
  resourceId: Id;
  environmentId?: Id;
  description?: Text;
}
/**
 * One known use of one operation or message between two components. The arrow points the way the request or message travels: from the caller to the callee, from a producer to a channel, and from a channel to a consumer.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "interaction".
 */
export interface Interaction {
  id: Id;
  sourceId: Id;
  targetId: Id;
  /**
   * Short label, for example the operation or message name.
   */
  name?: string;
  description?: Text;
  /**
   * Application protocol in lowercase, or unknown. Known values: http, grpc, websocket, amqp, kafka, mqtt, sql, smtp, sftp, file, unknown.
   */
  protocol: string;
  pattern:
    | 'request-response'
    | 'one-way'
    | 'publish-subscribe'
    | 'point-to-point'
    | 'streaming'
    | 'batch'
    | 'polling'
    | 'callback'
    | 'unknown';
  direction?: 'source-to-target' | 'bidirectional' | 'unknown';
  /**
   * The operations or messages this interaction uses.
   */
  targets?: DocTarget[];
  environmentIds?: IdList;
  correlatesWith?: Id;
  dataAccess?: DataAccess[];
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataAccess".
 */
export interface DataAccess {
  entityId: Id;
  mode: 'read' | 'write' | 'read-write';
  description?: Text;
}
/**
 * A relationship that is not communication, such as ownership.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "relationship".
 */
export interface Relationship {
  id: Id;
  /**
   * Known values: owns, depends-on, replaces, related-to.
   */
  kind: string;
  sourceId: Id;
  targetId: Id;
  description?: Text;
  formerIds?: FormerIds;
}
/**
 * A named business scenario. Flows derived from code describe supported scenarios, not observed executions.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "flow".
 */
export interface Flow {
  id: Id;
  name: string;
  description?: Text;
  /**
   * What starts the flow.
   */
  trigger?: string;
  /**
   * @minItems 1
   */
  steps: [Step, ...Step[]];
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * A step that uses a recorded interaction.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "interactionStep".
 */
export interface InteractionStep {
  type: 'interaction';
  id: Id;
  interactionId: Id;
  /**
   * Which leg of a request-response interaction the step shows.
   */
  leg?: 'request' | 'response';
  description?: Text;
  /**
   * Processing continues asynchronously after this step.
   */
  asyncBoundary?: boolean;
  retry?: RetryPolicy;
  onFailure?: FailurePath;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "retryPolicy".
 */
export interface RetryPolicy {
  maxAttempts?: number;
  /**
   * For example "exponential, starting at 1 second".
   */
  backoff?: string;
  description?: Text;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "failurePath".
 */
export interface FailurePath {
  description?: Text;
  /**
   * @minItems 1
   */
  steps: [Step, ...Step[]];
}
/**
 * Work done inside one component, without communication.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "actionStep".
 */
export interface ActionStep {
  type: 'action';
  id: Id;
  componentId: Id;
  description: Text;
  asyncBoundary?: boolean;
  retry?: RetryPolicy;
  onFailure?: FailurePath;
}
/**
 * Exactly one branch runs, depending on its condition.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "choiceStep".
 */
export interface ChoiceStep {
  type: 'choice';
  id: Id;
  description?: Text;
  /**
   * @minItems 1
   */
  branches: [
    {
      condition: string;
      steps: Step[];
    },
    ...{
      condition: string;
      steps: Step[];
    }[]
  ];
}
/**
 * All branches run at the same time; the flow continues when all are done.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "parallelStep".
 */
export interface ParallelStep {
  type: 'parallel';
  id: Id;
  description?: Text;
  /**
   * @minItems 2
   */
  branches: [
    {
      name?: string;
      /**
       * @minItems 1
       */
      steps: [Step, ...Step[]];
    },
    {
      name?: string;
      /**
       * @minItems 1
       */
      steps: [Step, ...Step[]];
    },
    ...{
      name?: string;
      /**
       * @minItems 1
       */
      steps: [Step, ...Step[]];
    }[]
  ];
}
/**
 * The flow waits for an event, for example a delayed callback.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "waitStep".
 */
export interface WaitStep {
  type: 'wait';
  id: Id;
  description: Text;
  /**
   * For example "15 minutes".
   */
  timeout?: string;
  onFailure?: FailurePath;
}
/**
 * Runs another flow at this point.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "subflowStep".
 */
export interface SubflowStep {
  type: 'subflow';
  id: Id;
  flowId: Id;
  description?: Text;
}
/**
 * The flow ends here.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "endStep".
 */
export interface EndStep {
  type: 'end';
  id: Id;
  outcome: 'success' | 'failure' | 'cancelled';
  description?: Text;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "document".
 */
export interface Document {
  id: Id;
  name: string;
  format:
    'openapi' | 'asyncapi' | 'json-schema' | 'avro' | 'graphql' | 'protobuf' | 'markdown' | 'other';
  /**
   * Version of the format, for example 3.1.0 for OpenAPI.
   */
  formatVersion?: string;
  /**
   * Version of the document itself, for example its info.version.
   */
  documentVersion?: string;
  mediaType?: 'application/json' | 'application/yaml' | 'text/markdown' | 'text/plain';
  /**
   * The document, unchanged, in its own format. Only internal references (#/...) are resolved; anything else is reported and never fetched.
   */
  content: string;
  sourceId?: Id;
  description?: Text;
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataStore".
 */
export interface DataStore {
  id: Id;
  componentId: Id;
  /**
   * For example postgresql, mysql, dynamodb or mongodb.
   */
  engine: string;
  engineVersion?: string;
  description?: Text;
  entities: DataEntity[];
  snapshots?: DataSnapshot[];
  formerIds?: FormerIds;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataEntity".
 */
export interface DataEntity {
  id: Id;
  name: string;
  /**
   * Known values: table, view, collection, key-space, topic, file.
   */
  kind?: string;
  /**
   * Schema, database or keyspace that contains the entity.
   */
  namespace?: string;
  description?: Text;
  formerIds?: FormerIds;
}
/**
 * The structure of a data store as known from one source: the expected state from migrations, the captured state of an environment from an export, documentation, or inference.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataSnapshot".
 */
export interface DataSnapshot {
  id: Id;
  origin: 'migrations' | 'export' | 'documentation' | 'inferred';
  environmentId?: Id;
  capturedAt?: DateTime;
  sourceId?: Id;
  description?: Text;
  structures: EntityStructure[];
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "entityStructure".
 */
export interface EntityStructure {
  entityId: Id;
  fields?: Field[];
  keys?: Key[];
  indexes?: Index[];
  relations?: Relation[];
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "field".
 */
export interface Field {
  name: string;
  type: string;
  nullable?: boolean;
  default?: string;
  description?: Text;
  basis?: Basis;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "key".
 */
export interface Key {
  name?: string;
  kind: 'primary' | 'unique' | 'foreign';
  /**
   * @minItems 1
   */
  fields: [string, ...string[]];
  references?: EntityReference;
  description?: Text;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "entityReference".
 */
export interface EntityReference {
  entityId: Id;
  /**
   * @minItems 1
   */
  fields: [string, ...string[]];
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "index".
 */
export interface Index {
  name: string;
  /**
   * @minItems 1
   */
  fields: [string, ...string[]];
  unique?: boolean;
  /**
   * Index method, for example btree, hash or gin.
   */
  method?: string;
  description?: Text;
}
/**
 * A relationship between entities that is not necessarily enforced by a key.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "relation".
 */
export interface Relation {
  name?: string;
  /**
   * @minItems 1
   */
  fields: [string, ...string[]];
  references: EntityReference;
  cardinality?: 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
  basis?: Basis;
  description?: Text;
}
/**
 * Where facts come from. URLs are informational and never fetched.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "source".
 */
export interface Source {
  id: Id;
  kind: 'repository' | 'document' | 'database-export' | 'log-export' | 'interview' | 'other';
  repositoryId?: Id;
  commit?: string;
  path?: string;
  documentId?: Id;
  version?: string;
  url?: Url;
  capturedAt?: DateTime;
  description?: Text;
}
/**
 * One discovery activity and what it covered.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "discoveryRun".
 */
export interface DiscoveryRun {
  id: Id;
  method: 'manual' | 'static-analysis' | 'ai-assisted' | 'log-correlation' | 'import' | 'other';
  tool?: {
    name: string;
    version?: string;
  };
  startedAt?: DateTime;
  completedAt?: DateTime;
  analyzedIds?: IdList;
  excludedIds?: IdList;
  notes?: Text;
}
/**
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "evidence".
 */
export interface Evidence {
  id: Id;
  subjectId: Id;
  /**
   * JSON Pointer of the attribute within the subject, for example /protocol.
   */
  field?: string;
  basis: Basis;
  /**
   * How certain the producer is. Kept separate from how recent the evidence is.
   */
  confidence?: 'high' | 'medium' | 'low' | 'unknown';
  observedAt?: DateTime;
  sourceId?: Id;
  discoveryRunId?: Id;
  note?: Text;
}
/**
 * Sources disagree about one attribute. The value on the subject itself is the producer's primary choice; viewers show every claim.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "contradiction".
 */
export interface Contradiction {
  id: Id;
  subjectId: Id;
  /**
   * JSON Pointer of the attribute within the subject.
   */
  field: string;
  description?: Text;
  /**
   * @minItems 2
   */
  claims: [
    {
      /**
       * The claimed value.
       */
      value: {
        [k: string]: unknown;
      };
      evidenceIds?: IdList;
      note?: Text;
    },
    {
      /**
       * The claimed value.
       */
      value: {
        [k: string]: unknown;
      };
      evidenceIds?: IdList;
      note?: Text;
    },
    ...{
      /**
       * The claimed value.
       */
      value: {
        [k: string]: unknown;
      };
      evidenceIds?: IdList;
      note?: Text;
    }[]
  ];
}
