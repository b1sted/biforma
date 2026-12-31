/**
 * Minimal JSON Schema (draft 2020-12 subset) validator used by the schema
 * contract tests. It intentionally supports only the keywords used in
 * schemas/*.schema.json so tests stay dependency-free.
 */

type SchemaObject = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function typeMatches(data: unknown, expected: string): boolean {
    switch (expected) {
        case 'object':
            return isRecord(data);
        case 'array':
            return Array.isArray(data);
        case 'string':
            return typeof data === 'string';
        case 'boolean':
            return typeof data === 'boolean';
        case 'number':
            return typeof data === 'number' && Number.isFinite(data);
        case 'integer':
            return typeof data === 'number' && Number.isInteger(data);
        case 'null':
            return data === null;
        default:
            return false;
    }
}

function resolveRef(ref: string, root: SchemaObject): SchemaObject | null {
    if (!ref.startsWith('#/')) return null;
    let current: unknown = root;
    for (const rawPart of ref.slice(2).split('/')) {
        const part = rawPart.replace(/~1/g, '/').replace(/~0/g, '~');
        if (!isRecord(current) || !(part in current)) return null;
        current = current[part];
    }
    return isRecord(current) ? current : null;
}

function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((value, index) => deepEqual(value, b[index]));
    }
    if (isRecord(a) && isRecord(b)) {
        const aKeys = Object.keys(a);
        const bKeys = Object.keys(b);
        return aKeys.length === bKeys.length && aKeys.every((key) => key in b && deepEqual(a[key], b[key]));
    }
    return false;
}

function validateNode(data: unknown, schema: unknown, root: SchemaObject, path: string): string[] {
    if (typeof schema === 'boolean') {
        return schema ? [] : [`${path}: schema rejects any value`];
    }
    if (!isRecord(schema)) return [`${path}: invalid schema node`];

    if (typeof schema.$ref === 'string') {
        const target = resolveRef(schema.$ref, root);
        if (!target) return [`${path}: unresolved schema reference ${schema.$ref}`];
        return validateNode(data, target, root, path);
    }

    const errors: string[] = [];
    const schemaObj: SchemaObject = schema;

    if ('type' in schemaObj) {
        const expected = schemaObj.type;
        if (typeof expected === 'string') {
            if (!typeMatches(data, expected)) {
                errors.push(`${path}: expected ${expected}`);
                return errors;
            }
        } else if (Array.isArray(expected)) {
            const types = expected.filter((item): item is string => typeof item === 'string');
            if (!types.some((item) => typeMatches(data, item))) {
                errors.push(`${path}: expected one of ${types.join(', ')}`);
                return errors;
            }
        }
    }

    if (Array.isArray(schemaObj.enum) && !schemaObj.enum.some((value) => deepEqual(data, value))) {
        errors.push(`${path}: must be one of ${JSON.stringify(schemaObj.enum)}`);
    }

    if (typeof schemaObj.pattern === 'string' && typeof data === 'string') {
        if (!new RegExp(schemaObj.pattern).test(data)) {
            errors.push(`${path}: does not match pattern ${schemaObj.pattern}`);
        }
    }

    if (typeof schemaObj.minLength === 'number' && typeof data === 'string') {
        if (data.length < schemaObj.minLength) {
            errors.push(`${path}: string is shorter than ${schemaObj.minLength}`);
        }
    }

    if (typeof schemaObj.minimum === 'number' && typeof data === 'number') {
        if (data < schemaObj.minimum) errors.push(`${path}: must be >= ${schemaObj.minimum}`);
    }
    if (typeof schemaObj.maximum === 'number' && typeof data === 'number') {
        if (data > schemaObj.maximum) errors.push(`${path}: must be <= ${schemaObj.maximum}`);
    }

    if (Array.isArray(schemaObj.anyOf)) {
        const branchErrors = schemaObj.anyOf.map((branch) => validateNode(data, branch, root, path));
        if (!branchErrors.some((branch) => branch.length === 0)) {
            errors.push(`${path}: does not match any allowed shape`);
        }
    }

    if (Array.isArray(schemaObj.oneOf)) {
        const branchErrors = schemaObj.oneOf.map((branch) => validateNode(data, branch, root, path));
        const matches = branchErrors.filter((branch) => branch.length === 0).length;
        if (matches !== 1) {
            errors.push(`${path}: must match exactly one allowed shape (matched ${matches})`);
        }
    }

    if (Array.isArray(schemaObj.allOf)) {
        for (const branch of schemaObj.allOf) {
            errors.push(...validateNode(data, branch, root, path));
        }
    }

    if (Array.isArray(data)) {
        if (typeof schemaObj.minItems === 'number' && data.length < schemaObj.minItems) {
            errors.push(`${path}: must contain at least ${schemaObj.minItems} items`);
        }
        if (typeof schemaObj.maxItems === 'number' && data.length > schemaObj.maxItems) {
            errors.push(`${path}: must contain at most ${schemaObj.maxItems} items`);
        }
        if (schemaObj.items !== undefined) {
            data.forEach((item, index) => {
                errors.push(...validateNode(item, schemaObj.items, root, `${path}[${index}]`));
            });
        }
    }

    if (isRecord(data)) {
        const keys = Object.keys(data);
        if (typeof schemaObj.minProperties === 'number' && keys.length < schemaObj.minProperties) {
            errors.push(`${path}: must contain at least ${schemaObj.minProperties} properties`);
        }

        const properties: Record<string, unknown> = isRecord(schemaObj.properties) ? schemaObj.properties : {};
        const patternProperties: Array<[RegExp, unknown]> = isRecord(schemaObj.patternProperties)
            ? Object.entries(schemaObj.patternProperties).map(([pattern, child]) => [new RegExp(pattern), child])
            : [];
        const matchedKeys = new Set<string>();

        if (Array.isArray(schemaObj.required)) {
            for (const key of schemaObj.required) {
                if (typeof key === 'string' && !(key in data)) {
                    errors.push(`${path}: missing required property "${key}"`);
                }
            }
        }

        for (const key of keys) {
            const value = data[key];
            if (Object.prototype.hasOwnProperty.call(properties, key)) {
                matchedKeys.add(key);
                errors.push(...validateNode(value, properties[key], root, `${path}.${key}`));
            }
            for (const [pattern, childSchema] of patternProperties) {
                if (pattern.test(key)) {
                    matchedKeys.add(key);
                    errors.push(...validateNode(value, childSchema, root, `${path}.${key}`));
                }
            }
        }

        if (schemaObj.additionalProperties === false) {
            for (const key of keys) {
                if (!matchedKeys.has(key)) {
                    errors.push(`${path}: unexpected property "${key}"`);
                }
            }
        } else if (isRecord(schemaObj.additionalProperties) || typeof schemaObj.additionalProperties === 'boolean') {
            for (const key of keys) {
                if (!matchedKeys.has(key)) {
                    errors.push(...validateNode(data[key], schemaObj.additionalProperties, root, `${path}.${key}`));
                }
            }
        }
    }

    return errors;
}

export function validateAgainstSchema(data: unknown, schema: unknown): string[] {
    if (!isRecord(schema)) return ['$: invalid root schema'];
    return validateNode(data, schema, schema, '$');
}
