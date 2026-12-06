# Your JSON parser is eating the last four digits

A support ticket I keep seeing from teams that hit it first in production: an order ID comes back from the API, gets stored, gets rendered — and the last four digits are wrong. Not all of them. Just the tail.

```js
const body = '{"id":12345678901234567890}';
JSON.parse(body).id
// 12345678901234567000
```

The number arrived intact. The database has it intact. The JSON text on the wire is correct. Something between the bytes and the object literal quietly rewrote it.

## It is not a bug, it is the spec

JavaScript has one numeric type, and it is a 64-bit float. Integers are exact only up to `Number.MAX_SAFE_INTEGER`, which is 9007199254740991 (2^53 − 1). Above that, the representation cannot hold every integer, so the parser rounds to the nearest representable value.

That is `JSON.parse` doing exactly what the language requires. The rounding is silent, which is what makes it dangerous — you do not get a warning, you get a slightly different number.

This bites in predictable places:

- **Snowflake IDs** from X/Twitter, Discord, Instagram — all deliberately larger than 2^53
- **Postgres `bigint`** and `uuid`-adjacent identifiers that cross into 64-bit territory
- **Money**, where `1234.10` round-tripping through a float can come back as `1234.0999999999999`
- **Version strings and schema defaults**, where `1.0` and `1` are different values but both are numbers in JSON

## The usual workaround does not work

The first instinct is a `reviver`:

```js
JSON.parse(body, (key, value) => typeof value === 'number' ? String(value) : value)
// { id: '12345678901234567000' }   ← still wrong
```

The reviver runs *after* parsing. The value handed to it is already the rounded number. Converting it to a string at that point preserves the damage, not the original.

Regex-replacing the source text before parsing does work, but only if every number you care about happens to be unique in shape, which is rarely true.

## So the fix has to happen at parse time

The only place the original digits still exist is the source text. Any approach that starts from the parsed object is already too late.

That is the entire idea behind [exact-json](https://github.com/lidongyang-Ethan/exact-json), a small parser I extracted from the JSON viewer I am building. It works in four steps:

1. Run `JSON.parse` first, so malformed input still throws the `SyntaxError` you expect
2. Scan the source once for number tokens, and keep the ones where `String(Number(token)) !== token`
3. Rewrite those into sentinel-prefixed strings, re-parse, and convert the sentinels back into `NumberLiteral` objects
4. If nothing needed protecting, skip all of that and return the first parse result

The comparison in step 2 is the whole trick. One test catches precision loss, trailing zeros, and exponent formatting at the same time — anything where the literal does not survive a round trip through a `Number` needs protecting.

```js
const ExactJSON = require('exact-json');

const data = ExactJSON.parse('{"id":12345678901234567890,"price":1.0}');
String(data.id);       // '12345678901234567890'
String(data.price);    // '1.0'
ExactJSON.stringify(data);
// '{"id":12345678901234567890,"price":1.0}'
```

Numbers that *do* survive the round trip are returned as ordinary numbers, so nothing changes for the 99% of JSON that was never in danger.

## The honest part: it is slower

Scanning the source costs time. On 100,000 records, measured on Node 22:

| Document | Size | `JSON.parse` | `exact-json` |
|---|---|---|---|
| Plain numbers | 5.55 MB | 25.9 ms | 76.6 ms |
| Lossy big integers | 6.89 MB | 39.9 ms | 197.3 ms |

Three to five times slower, depending on how many literals need protecting.

That is a real cost, and it is why I do not recommend reaching for this by default. Use the native parser unless you actually handle identifiers above 2^53 or care about formatting. But if you do, the decision has to be made when you parse — there is no recovering the digits later.

## Two loose ends worth knowing

`NumberLiteral` deliberately has no `valueOf()`. An earlier version did, and `marker + value` silently called it, turning the exact text back into a rounded float. The object implements `toString()` and nothing else, so a stray `+` cannot quietly undo the whole point.

And this is not a new problem — [lossless-json](https://github.com/josdejong/lossless-json) and [json-bigint](https://github.com/sidorares/json-bigint) have solved it for years, more thoroughly than mine. `exact-json` exists because I wanted one file I can read in a sitting, with no dependencies, that preserves the literal instead of converting it.

---

*Build the thing, then write down where it bit you. That is the whole blog strategy.*
