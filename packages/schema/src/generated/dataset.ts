// Generated from spec/0.9/dataset.schema.yaml by scripts/build.ts. Do not edit.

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
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "presentIn".
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "absentFrom".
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
 * How well a component is known. covered: its own code or configuration was analyzed. partial: it is described well enough, but from indirect sources such as its callers, its contracts or documents. uncovered: it is known to exist, but nothing specific enough is known yet. Its interactions, data stores and contracts take their coverage from it.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "coverage".
 */
export type Coverage = 'covered' | 'partial' | 'uncovered';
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
 * A self-contained description of a software system: its components, where they run, how they interact, the business flows they support, their contract documents and data stores, how well each component is covered and the sources it rests on.
 */
export interface Dataset {
  /**
   * Optional reference to this schema for editor support. Tools never fetch it.
   */
  $schema?: string;
  /**
   * Version of the dataset format (MAJOR.MINOR).
   */
  specVersion: '0.9';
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
   * Groups of components that are built and run together to provide one capability, such as an application made of an API, a worker and their database. A system does not run on its own.
   */
  systems?: System[];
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
   * Where the logs of the components can be read: an index, a data stream, a data view or a log group of a log system, with the components that write to it and where it is in each environment. Metadata only: tools never query a log system.
   */
  logSources?: LogSource[];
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
   * Where the facts come from: repositories at a commit, documents and anything else, each with the date it was read.
   */
  sources?: Source[];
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
  topics?: StringList;
  /**
   * Who uses the term with this meaning. common: everyone, in everyday language. industry: the trade or profession, the same in any company of it. company: this organisation only, such as its own jargon, product names and abbreviations.
   */
  scope?: 'common' | 'industry' | 'company';
  /**
   * How much prior knowledge the term takes. basic: general knowledge. intermediate: known to anyone who works in business or IT. advanced: known to people who work in this field. expert: narrow specialist knowledge.
   */
  level?: 'basic' | 'intermediate' | 'advanced' | 'expert';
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
   * The business capability, as a short noun phrase in sentence case, such as "Payments" or "Customer accounts".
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
 * A group of components that work together to provide one capability and are usually built and released together, such as an application made of an API, a worker and its database. A system does not run on its own: its components do, and their interactions are recorded on them. Viewers draw it as a frame around its components and count their interactions with the rest as its own.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "system".
 */
export interface System {
  id: Id;
  /**
   * The name people use for it, in sentence case, without technical prefixes or suffixes, such as "Order management" or "Ledger".
   */
  name: string;
  /**
   * One sentence about what the system is for, starting with a verb in the third person and ending with a full stop, such as "Takes orders and hands them to fulfilment."
   */
  purpose?: string;
  description?: Text;
  domainId?: Id;
  repositoryIds?: IdList;
  aliases?: StringList;
  sourceIds?: IdList;
  /**
   * Links to further documentation, opened only when clicked.
   */
  links?: Link[];
  tags?: StringList;
  formerIds?: FormerIds;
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
 * Anything that runs or keeps data on its own and can be addressed in the architecture: a client, a service, a function, a job, a data store, a broker, a channel or an external system. Modules inside one process are not components of their own.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "component".
 */
export interface Component {
  id: Id;
  /**
   * The name people use for it, in sentence case, without technical prefixes or suffixes, environment or version, such as "Transfer service" or "Order database". The primary label everywhere.
   */
  name: string;
  /**
   * What the component is. Known values: web-client and mobile-client (what users run), service (a long-running backend), function (serverless code run per event), job (runs on a schedule or by hand), gateway (routes calls from clients to services), data-store (a database or file store that keeps data), cache (keeps copies to answer faster), broker (a message broker itself), channel (a topic or queue in a broker), external-system (run by someone else), library (shared code not deployed on its own), unknown (known to exist, kind not identified). Other values are allowed and shown as given; prefer a known one.
   */
  kind: string;
  /**
   * One sentence about what the component is for, starting with a verb in the third person and ending with a full stop, such as "Keeps each customer's wallets and balances." Shown next to its name.
   */
  purpose?: string;
  description?: Text;
  responsibilities?: StringList;
  technology?: Technology;
  domainId?: Id;
  systemId?: Id;
  parentId?: Id;
  repositoryIds?: IdList;
  aliases?: StringList;
  codenames?: StringList;
  infrastructureIds?: StringList;
  coverage?: Coverage;
  coverageNote?: Text;
  /**
   * Whether the component is in use. active, the default: it runs as part of the system. deprecated: it still runs but is being replaced or phased out. retired: it no longer runs and stays in the dataset for its history, such as a legacy project mapped after it was shut down. Viewers leave retired components off the map of the system unless asked.
   */
  lifecycle?: 'active' | 'deprecated' | 'retired';
  /**
   * True for a component that supports the system without being part of its architecture, such as a web analytics or a reporting tool. Viewers leave it off the map of the system unless asked, and show it wherever it takes part, such as in a flow. Default false.
   */
  peripheral?: boolean;
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
  sourceIds?: IdList;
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
  /**
   * The version that runs there, as the deployment names it, such as an image tag or the app version of a chart. Viewers compare it with the version the description was read at.
   */
  version?: string;
  description?: Text;
}
/**
 * A place in a log system where components write their logs, such as an Elasticsearch data stream that several services share, told apart by a field.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "logSource".
 */
export interface LogSource {
  id: Id;
  /**
   * The log system. Known values: elasticsearch, opensearch, loki, cloudwatch, splunk, other.
   */
  system: string;
  /**
   * What it is in that system. Known values: index, index-pattern, data-stream, data-view, log-group, stream, other.
   */
  kind: string;
  /**
   * The field that tells the writers apart when they share the place, such as service.name; each writer gives its value. Leave it out when every writer has a place of its own.
   */
  field?: string;
  /**
   * The components that write to it.
   *
   * @minItems 1
   */
  writers: [LogWriter, ...LogWriter[]];
  /**
   * What it is called in each environment: one name without environments when it is called the same everywhere.
   *
   * @minItems 1
   */
  names: [LogName, ...LogName[]];
  description?: Text;
  /**
   * Further documentation, such as a runbook; opened only when clicked.
   */
  links?: Link[];
  formerIds?: FormerIds;
}
/**
 * A component that writes to a log source, and how its lines are found there.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "logWriter".
 */
export interface LogWriter {
  componentId: Id;
  /**
   * What the log source's field says for this component, such as wallet-service for service.name.
   */
  value?: string;
}
/**
 * The name of a log source in the environments it applies to: every environment when none is given.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "logName".
 */
export interface LogName {
  /**
   * What to pick or type in the log system, such as an index pattern, a data stream or a log group name.
   */
  name: string;
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
  url?: Url;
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
   * A short label in sentence case: for a request, what it asks for as a verb phrase ("Reserve stock"); for a message, the event it carries ("Order placed"), the same on both sides of the channel. Not the operation ID, which belongs in targets.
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
   * The operations or messages this interaction uses. Give them whenever a document describes them, on every hop: from a client and from a gateway, from a producer and to a consumer. Who calls or receives an operation is read from them.
   */
  targets?: DocTarget[];
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
   * What happens, as a phrase in sentence case starting with a verb, such as "Add money from a card".
   */
  name: string;
  description?: Text;
  /**
   * What starts the flow, in one sentence.
   */
  trigger?: string;
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
  /**
   * The steps, in order.
   *
   * @minItems 1
   */
  steps: [Step, ...Step[]];
  /**
   * The main stages of the flow's story, in order, for an outline before the steps. Each starts with a step and lasts until the next one starts; the first starts with the first step. Optional; worth giving a flow of more than about ten steps.
   *
   * @minItems 1
   */
  phases?: [Phase, ...Phase[]];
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
  description?: Text;
  /**
   * The branches, each with its condition.
   *
   * @minItems 1
   */
  branches: [
    {
      /**
       * When this branch runs, as a short statement such as "Approved" or "Rejected by risk rules". A business decision; a technical failure is the onFailure of its step.
       */
      condition: string;
      /**
       * The steps of the branch.
       */
      steps: Step[];
    },
    ...{
      /**
       * When this branch runs, as a short statement such as "Approved" or "Rejected by risk rules". A business decision; a technical failure is the onFailure of its step.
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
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
  environmentIds?: IdList;
  exceptEnvironmentIds?: IdList;
  /**
   * How the flow ends.
   */
  outcome: 'success' | 'failure' | 'cancelled';
  description?: Text;
}
/**
 * A main stage of a flow. A step belongs to the last phase that starts at or before it in the order the steps are written, branches and failure paths included; the steps of a subflow belong to the phase of the subflow step.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "phase".
 */
export interface Phase {
  id: Id;
  /**
   * A few words in business terms, such as "Payment initiation".
   */
  name: string;
  description?: Text;
  startStepId: Id;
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
 * Where facts come from, with the date it was read and, for a repository, the commit. URLs are informational and never fetched.
 *
 * This interface was referenced by `Dataset`'s JSON-Schema
 * via the `definition` "source".
 */
export interface Source {
  id: Id;
  /**
   * repository: code or configuration at a commit. document: documentation or a contract. other: anything else, such as a database export or a conversation.
   */
  kind: 'repository' | 'document' | 'other';
  repositoryId?: Id;
  /**
   * The commit the facts were read at, so that an update can tell what changed.
   */
  commit?: string;
  /**
   * The version of what was read, as its project names it: the release tag at the commit or the version in its build file, such as 2.4.0; for a document, its own version.
   */
  version?: string;
  /**
   * A file or folder within the repository.
   */
  path?: string;
  documentId?: Id;
  url?: Url;
  capturedAt?: DateTime;
  description?: Text;
}
