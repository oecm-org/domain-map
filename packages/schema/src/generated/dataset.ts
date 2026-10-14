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
  /**
   * Business terms with their definitions, linked to the objects they concern.
   */
  glossary?: GlossaryTerm[];
  /**
   * Business domains that group components; nest them with parentId.
   */
  domains?: Domain[];
  /**
   * The environments the system runs in, such as production and staging.
   */
  environments?: Environment[];
  /**
   * Source repositories; one repository can hold several components.
   */
  repositories?: Repository[];
  /**
   * Everything that can be addressed in the architecture: clients, services, functions, jobs, data stores, brokers, channels and external systems.
   */
  components?: Component[];
  /**
   * Where things run: accounts, regions, networks, clusters, namespaces, hosts and managed services.
   */
  deploymentResources?: DeploymentResource[];
  /**
   * Which component runs on which resource, in which environment.
   */
  deployments?: Deployment[];
  /**
   * Communication between components, one per operation or message used.
   */
  interactions?: Interaction[];
  /**
   * Relationships that are not communication, such as ownership or replacement.
   */
  relationships?: Relationship[];
  /**
   * Business scenarios told as steps over the interactions.
   */
  flows?: Flow[];
  /**
   * Contract documents embedded as text: OpenAPI, AsyncAPI, JSON Schema, Avro, GraphQL, protobuf or Markdown.
   */
  documents?: Document[];
  /**
   * The tables or collections of data-store components, and their structure as each source knows it.
   */
  dataStores?: DataStore[];
  /**
   * Where facts come from: repositories and commits, documents, exports and interviews.
   */
  sources?: Source[];
  /**
   * The activities that collected the facts, and what they covered.
   */
  discoveryRuns?: DiscoveryRun[];
  /**
   * Which source supports which fact, how, how confidently and when.
   */
  evidence?: Evidence[];
  /**
   * Attributes that sources disagree about.
   */
  contradictions?: Contradiction[];
}
/**
 * What the dataset is: its identity, revision and the tool that produced it.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "datasetInfo".
 */
export interface DatasetInfo {
  id: Id;
  /**
   * Human-readable name of the system, or of the part of it the dataset describes.
   */
  name: string;
  description?: Text;
  /**
   * Producer-defined revision label, for example a commit hash or a date.
   */
  revision?: string;
  generatedAt?: DateTime;
  /**
   * The tool that produced the dataset, if any.
   */
  generator?: {
    /**
     * Name of the tool.
     */
    name: string;
    /**
     * Version of the tool.
     */
    version?: string;
  };
  /**
   * Evidence older than this many days is shown as outdated. Viewers default to 180 days when this is missing.
   */
  staleAfterDays?: number;
}
/**
 * A business term, so that readers understand the words used in names and flows.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "glossaryTerm".
 */
export interface GlossaryTerm {
  id: Id;
  /**
   * The term as people use it.
   */
  term: string;
  definition: Text;
  synonyms?: StringList;
  relatedIds?: IdList;
  formerIds?: FormerIds;
}
/**
 * A business area that groups components, such as payments or customer accounts.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "domain".
 */
export interface Domain {
  id: Id;
  /**
   * Human-readable name.
   */
  name: string;
  description?: Text;
  parentId?: Id;
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * An environment the system runs in.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "environment".
 */
export interface Environment {
  id: Id;
  /**
   * Human-readable name, such as Production.
   */
  name: string;
  /**
   * What the environment is for.
   */
  kind?: 'production' | 'staging' | 'test' | 'development' | 'other';
  description?: Text;
  formerIds?: FormerIds;
}
/**
 * A source code repository.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "repository".
 */
export interface Repository {
  id: Id;
  /**
   * The name people know it by, for example its path.
   */
  name: string;
  url?: Url;
  /**
   * The branch facts are read from unless a source says otherwise.
   */
  defaultBranch?: string;
  description?: Text;
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * Anything that can be addressed in the architecture: a client, a service, a function, a job, a data store, a broker, a channel or an external system.
 *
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
  /**
   * Contract documents, or parts of them, that describe what the component offers.
   */
  documentation?: DocTarget[];
  /**
   * Links to further documentation, opened only when clicked.
   */
  links?: Link[];
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * What a component is built with or runs on. Viewers show the product, or the language with its runtime and framework.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "technology".
 */
export interface Technology {
  /**
   * Programming language, for example Kotlin or Python.
   */
  language?: string;
  /**
   * Runtime, for example JVM 21 or Node.js 22.
   */
  runtime?: string;
  /**
   * Main framework, for example Spring Boot or FastAPI.
   */
  framework?: string;
  /**
   * A product or managed service, for example a database engine or a broker.
   */
  product?: string;
  /**
   * Version of the product, or of the runtime when there is no product.
   */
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
 * A labeled link to further information.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "link".
 */
export interface Link {
  /**
   * What the link opens.
   */
  label: string;
  url: Url;
}
/**
 * Something components run on or in: an account, a region, a network, a cluster, a namespace, a host or a managed service.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "deploymentResource".
 */
export interface DeploymentResource {
  id: Id;
  /**
   * Human-readable name.
   */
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
 * A component running on a resource, in one environment or in all of them.
 *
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
  /**
   * How the communication works: a request with a response, a message without one, a message to a topic or to a queue, a stream, a batch transfer, polling, or a callback.
   */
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
  /**
   * Whether data flows one way or both ways; the arrow always follows the request or message.
   */
  direction?: 'source-to-target' | 'bidirectional' | 'unknown';
  /**
   * The operations or messages this interaction uses.
   */
  targets?: DocTarget[];
  environmentIds?: IdList;
  correlatesWith?: Id;
  /**
   * The tables or collections it reads or writes, for interactions with a data store.
   */
  dataAccess?: DataAccess[];
  tags?: StringList;
  formerIds?: FormerIds;
}
/**
 * One table or collection that an interaction reads or writes.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataAccess".
 */
export interface DataAccess {
  entityId: Id;
  /**
   * Whether the interaction reads, writes, or both.
   */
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
  /**
   * Human-readable name of the scenario.
   */
  name: string;
  description?: Text;
  /**
   * What starts the flow.
   */
  trigger?: string;
  /**
   * The steps, in order.
   *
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
 * How a step is tried again after a failure.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "retryPolicy".
 */
export interface RetryPolicy {
  /**
   * How many attempts in total, the first one included.
   */
  maxAttempts?: number;
  /**
   * For example "exponential, starting at 1 second".
   */
  backoff?: string;
  description?: Text;
}
/**
 * What happens when a step fails for good: steps of their own, often ending in failure.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "failurePath".
 */
export interface FailurePath {
  description?: Text;
  /**
   * The steps of the failure path.
   *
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
  /**
   * Processing continues asynchronously after this step.
   */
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
   * The branches, each with its condition.
   *
   * @minItems 1
   */
  branches: [
    {
      /**
       * When this branch runs.
       */
      condition: string;
      /**
       * The steps of the branch.
       */
      steps: Step[];
    },
    ...{
      /**
       * When this branch runs.
       */
      condition: string;
      /**
       * The steps of the branch.
       */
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
   * The branches that run at the same time.
   *
   * @minItems 2
   */
  branches: [
    {
      /**
       * A name for the branch.
       */
      name?: string;
      /**
       * The steps of the branch.
       *
       * @minItems 1
       */
      steps: [Step, ...Step[]];
    },
    {
      /**
       * A name for the branch.
       */
      name?: string;
      /**
       * The steps of the branch.
       *
       * @minItems 1
       */
      steps: [Step, ...Step[]];
    },
    ...{
      /**
       * A name for the branch.
       */
      name?: string;
      /**
       * The steps of the branch.
       *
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
  /**
   * How the flow ends.
   */
  outcome: 'success' | 'failure' | 'cancelled';
  description?: Text;
}
/**
 * A contract document embedded as text, such as an OpenAPI or AsyncAPI document.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "document".
 */
export interface Document {
  id: Id;
  /**
   * Human-readable name.
   */
  name: string;
  /**
   * The format of the content.
   */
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
  /**
   * How the content is written.
   */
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
 * The data of one data-store component: its entities, and their structure as each source knows it.
 *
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
  /**
   * Version of the engine, for example 16.
   */
  engineVersion?: string;
  description?: Text;
  /**
   * Its tables, collections or other entities.
   */
  entities: DataEntity[];
  /**
   * Its structure as each source knows it; viewers show where they differ.
   */
  snapshots?: DataSnapshot[];
  formerIds?: FormerIds;
}
/**
 * A table, view, collection or other unit of data in a data store.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "dataEntity".
 */
export interface DataEntity {
  id: Id;
  /**
   * The name the store uses, without the namespace.
   */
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
  /**
   * Where the structure comes from: migrations (the expected state), an export (the captured state of an environment), documentation, or inference.
   */
  origin: 'migrations' | 'export' | 'documentation' | 'inferred';
  environmentId?: Id;
  capturedAt?: DateTime;
  sourceId?: Id;
  description?: Text;
  /**
   * The structure of each entity the source describes.
   */
  structures: EntityStructure[];
}
/**
 * The structure of one data entity in one snapshot. Leave out fields when the source does not list them; viewers then show them as unknown, not as missing.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "entityStructure".
 */
export interface EntityStructure {
  entityId: Id;
  /**
   * Its fields, in the order of the store.
   */
  fields?: Field[];
  /**
   * Its primary, unique and foreign keys.
   */
  keys?: Key[];
  /**
   * Its indexes.
   */
  indexes?: Index[];
  /**
   * Links to other entities that no key enforces.
   */
  relations?: Relation[];
}
/**
 * A field, column or attribute of a data entity.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "field".
 */
export interface Field {
  /**
   * The name the store uses.
   */
  name: string;
  /**
   * The type as the store states it, for example uuid or numeric(19,4).
   */
  type: string;
  /**
   * Whether the field can be empty. Viewers treat a missing value as "can be empty".
   */
  nullable?: boolean;
  /**
   * The default value, as the store states it.
   */
  default?: string;
  description?: Text;
  basis?: Basis;
}
/**
 * A primary, unique or foreign key of a data entity.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "key".
 */
export interface Key {
  /**
   * The name of the key or constraint in the store.
   */
  name?: string;
  /**
   * What kind of key.
   */
  kind: 'primary' | 'unique' | 'foreign';
  /**
   * The fields of the key, in order.
   *
   * @minItems 1
   */
  fields: [string, ...string[]];
  references?: EntityReference;
  description?: Text;
}
/**
 * The fields of another data entity that a key or a relation points to.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "entityReference".
 */
export interface EntityReference {
  entityId: Id;
  /**
   * Its fields, in the order of the pointing fields.
   *
   * @minItems 1
   */
  fields: [string, ...string[]];
}
/**
 * An index of a data entity.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "index".
 */
export interface Index {
  /**
   * The name of the index in the store.
   */
  name: string;
  /**
   * The indexed fields, in order.
   *
   * @minItems 1
   */
  fields: [string, ...string[]];
  /**
   * Whether the index enforces uniqueness.
   */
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
  /**
   * A name for the relation.
   */
  name?: string;
  /**
   * The fields that point.
   *
   * @minItems 1
   */
  fields: [string, ...string[]];
  references: EntityReference;
  /**
   * How many rows on each side.
   */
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
  /**
   * What kind of source.
   */
  kind: 'repository' | 'document' | 'database-export' | 'log-export' | 'interview' | 'other';
  repositoryId?: Id;
  /**
   * The commit the facts were read at.
   */
  commit?: string;
  /**
   * A file or folder within the repository or the export.
   */
  path?: string;
  documentId?: Id;
  /**
   * Version of the source, for example of a document.
   */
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
  /**
   * How the facts were collected.
   */
  method: 'manual' | 'static-analysis' | 'ai-assisted' | 'log-correlation' | 'import' | 'other';
  /**
   * The tool used, if any.
   */
  tool?: {
    /**
     * Name of the tool.
     */
    name: string;
    /**
     * Version of the tool.
     */
    version?: string;
  };
  startedAt?: DateTime;
  completedAt?: DateTime;
  analyzedIds?: IdList;
  excludedIds?: IdList;
  notes?: Text;
}
/**
 * Links a fact to where it comes from: the subject, optionally one of its fields, how it is known, how confidently and when.
 *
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
   * What each source says.
   *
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
