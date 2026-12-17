interface IgnoreRule {
  regex: RegExp;
  directoryOnly: boolean;
}

function globToRegExp(pattern: string): string {
  let out = '';
  for (let i = 0; i < pattern.length; i += 1) {
    const char = pattern[i]!;
    if (char === '*') {
      if (pattern[i + 1] === '*' && pattern[i + 2] === '/') {
        out += '(?:.*/)?';
        i += 2;
      } else if (pattern[i + 1] === '*') {
        out += '.*';
        i += 1;
      } else {
        out += '[^/]*';
      }
    } else if (char === '?') {
      out += '[^/]';
    } else if (char === '[') {
      const end = pattern.indexOf(']', i + 1);
      if (end > i) {
        out += pattern.slice(i, end + 1);
        i = end;
      } else {
        out += '\\[';
      }
    } else {
      out += char.replace(/[.+^${}()|\\]/g, '\\$&');
    }
  }
  return out;
}

function compileRule(rawLine: string): IgnoreRule | null {
  let line = rawLine.trim();
  if (!line || line.startsWith('#')) {
    return null;
  }
  if (line.startsWith('!')) {
    // Negation is intentionally out of scope for the starter ignore subset.
    return null;
  }

  const directoryOnly = line.endsWith('/');
  if (directoryOnly) {
    line = line.slice(0, -1);
  }
  if (!line) {
    return null;
  }

  const anchored = line.startsWith('/');
  if (anchored) {
    line = line.slice(1);
  }

  const hasSlash = line.includes('/');
  const body = globToRegExp(line);

  let expression: string;
  if (anchored || hasSlash) {
    expression = `^${body}$`;
  } else {
    expression = `(^|/)${body}$`;
  }

  return {
    regex: new RegExp(expression),
    directoryOnly
  };
}

export type IgnoreMatcher = (relPath: string, isDirectory: boolean) => boolean;

export function compileIgnoreRules(gitignoreContent: string): IgnoreMatcher {
  const rules = gitignoreContent
    .split(/\r?\n/)
    .map(compileRule)
    .filter((rule): rule is IgnoreRule => rule !== null);

  return (relPath: string, isDirectory: boolean): boolean => {
    if (rules.length === 0) {
      return false;
    }
    const normalized = relPath.replaceAll('\\', '/').replace(/^\/+/, '');
    return rules.some((rule) => {
      if (rule.directoryOnly && !isDirectory) {
        return rule.regex.test(normalized);
      }
      return rule.regex.test(normalized);
    });
  };
}
