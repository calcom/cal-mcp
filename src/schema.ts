import type { APITool } from "@buildwithlayer/openapi-to-tools/types.js";

const LOCAL_DEFINITION_REF_PREFIX = "#/$defs/";

type DefinitionMap = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const mergeSchemaObjects = (schema: unknown, siblingKeywords: unknown) => {
  if (!isRecord(schema) || !isRecord(siblingKeywords)) {
    return siblingKeywords;
  }

  return {
    ...schema,
    ...siblingKeywords,
  };
};

const inlineLocalRefs = (
  value: unknown,
  defs: DefinitionMap,
  refStack = new Set<string>(),
): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => inlineLocalRefs(item, defs, refStack));
  }

  if (!isRecord(value)) {
    return value;
  }

  const ref = value.$ref;
  if (typeof ref === "string" && ref.startsWith(LOCAL_DEFINITION_REF_PREFIX)) {
    const defName = ref.slice(LOCAL_DEFINITION_REF_PREFIX.length);
    const definition = defs[defName];

    if (definition !== undefined && !refStack.has(defName)) {
      const nextRefStack = new Set(refStack);
      nextRefStack.add(defName);

      const inlinedDefinition = inlineLocalRefs(definition, defs, nextRefStack);
      const siblingKeywords = { ...value };
      delete siblingKeywords.$ref;

      if (Object.keys(siblingKeywords).length === 0) {
        return inlinedDefinition;
      }

      return mergeSchemaObjects(
        inlinedDefinition,
        inlineLocalRefs(siblingKeywords, defs, nextRefStack),
      );
    }
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, nestedValue]) => [
      key,
      inlineLocalRefs(nestedValue, defs, refStack),
    ]),
  );
};

const hasLocalDefinitionRefs = (value: unknown): boolean => {
  if (Array.isArray(value)) {
    return value.some(hasLocalDefinitionRefs);
  }

  if (!isRecord(value)) {
    return false;
  }

  if (
    typeof value.$ref === "string" &&
    value.$ref.startsWith(LOCAL_DEFINITION_REF_PREFIX)
  ) {
    return true;
  }

  return Object.values(value).some(hasLocalDefinitionRefs);
};

const inlineToolDefinitionRefs = (tool: APITool): APITool => {
  const defs = tool.defs;
  if (!defs || Object.keys(defs).length === 0) {
    return tool;
  }

  const nextTool: APITool = {
    ...tool,
    body: tool.body
      ? (inlineLocalRefs(tool.body, defs) as APITool["body"])
      : tool.body,
    params: tool.params?.map(
      (param) => inlineLocalRefs(param, defs) as typeof param,
    ),
  };

  if (
    !hasLocalDefinitionRefs(nextTool.body) &&
    !hasLocalDefinitionRefs(nextTool.params)
  ) {
    nextTool.defs = {};
  }

  return nextTool;
};

export const inlineToolsDefinitionRefs = (apiTools: APITool[]): APITool[] =>
  apiTools.map(inlineToolDefinitionRefs);
