import { describe, expect, it } from 'vitest';
import { check } from '../../scripts/check-ftl.mjs';

const source = {
  'send.ftl': [
    '-brand = Send',
    'greeting = Hello { $name } from { -brand }',
    'empty = { "" }',
  ].join('\n'),
};

describe('check-ftl', () => {
  it('fails on an empty en-US message', () => {
    expect(check(source).errors).toEqual([
      'en-US/send.ftl:3: empty value in empty',
    ]);
  });

  it('fails on a translation using a variable en-US lacks or a term it does not define', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\ngreeting = Hello { $name } { -brand }' },
      { de: { 'send.ftl': 'greeting = Hallo { $user } von { -brand }' } }
    );
    expect(errors).toEqual([
      'de/send.ftl:1: greeting uses $user, which en-US lacks',
      'de/send.ftl:1: greeting references unknown term -brand',
    ]);
  });

  it('checks references inside a translated term', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\nlogo = { -brand }' },
      { de: { 'send.ftl': '-brand = { -missing }\nlogo = { -brand }' } }
    );
    expect(errors).toEqual([
      'de/send.ftl:1: -brand references unknown term -missing',
    ]);
  });

  it('lets a translated term take its own parameters', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\nlogo = { -brand }' },
      {
        de: {
          'send.ftl':
            '-brand = { $case ->\n    [gen] Sends\n   *[nom] Send\n  }\nlogo = { -brand(case: "gen") }',
        },
      }
    );
    expect(errors).toEqual([]);
  });

  it('only warns about messages a translation is missing', () => {
    const { errors, warnings } = check(
      { 'send.ftl': 'a = A\nb = B' },
      { de: { 'send.ftl': 'a = A' } }
    );
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
  });
});
