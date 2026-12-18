# Shopping list API

`POST /api/shopping` lets an outside service, such as a ChatGPT Action or an iPhone Shortcut, add items to the Chopin Liszt shopping list, either the main list or an extra list below it that it is told the name of. It can only add. Nothing here can read, tick, change or delete an item, and the reply never says what is on the list, so a leaked key can at worst add unwanted items.

The code is in `src/app/api/shopping/route.ts` and `src/services/shoppingapi.ts`.

## Request

```http
POST /api/shopping
Authorization: Bearer <key>
Content-Type: application/json

{ "items": ["Milk", "Eggs"], "list": "Hardware" }
```

- 1 to 20 items, each 1 to 255 characters once trimmed, with no line breaks.
- `list` is optional: the name of an extra list, up to 50 characters, ignoring case and spacing. With no name, or a name that matches no list, the items go on the main list, and the reply is the same either way, so a key can't be used to find out which lists exist. If two lists share a name, the first in the page's order is used.
- No other fields are accepted.
- An item already on the list it is going to and not yet ticked is skipped, ignoring case and spacing, as are repeats within a request. A retried request therefore adds nothing twice.
- New items go to the bottom of the list, unticked, and show on open lists straight away.

## Replies

| Status | Body                               | When                                                        |
| ------ | ---------------------------------- | ----------------------------------------------------------- |
| 200    | `{ "ok": true, "received": 2 }`    | Accepted. `received` counts the items sent, not those added |
| 400    | `{ "error": "invalid", ... }`      | The body is not as above                                    |
| 401    | `{ "error": "unauthorised", ... }` | No key, or not a key that is set up                         |
| 403    | `{ "error": "forbidden", ... }`    | Sent from a web page (any request with an `Origin` header)  |
| 413    | `{ "error": "too_large", ... }`    | Over 8 KB                                                   |
| 429    | `{ "error": "rate_limited", ... }` | Over a limit below                                          |
| 503    | `{ "error": "unavailable", ... }`  | The items could not be saved. Safe to retry                 |

## Keys and limits

Keys are set in the `SHOPPING_API_KEYS` environment variable as `label:hash` pairs separated by commas, where the hash is the key's SHA-256 in hex. Only hashes are stored, so the setting is not itself a working key. Give each service its own key and label: the label is recorded on the items it adds (`updatedBy` is `api:<label>`), and each key can be turned off alone. With no valid entries, every request is refused.

Each key can make 10 requests a minute and send 100 items a day. Skipped duplicates count towards the daily limit, as the reply cannot say which were skipped. The counts are kept in the `apiLimits` collection, which the Security Rules close to browsers.

## Connecting a service

Replace `<site>` with the site's address and `<key>` with your key. Never commit a real key or hash to this repository.

### 1. Make a key

Run this on your own computer. It prints a new random key and its hash:

```bash
node -e "const c=require('crypto');const k=c.randomBytes(32).toString('base64url');console.log('Key:  '+k);console.log('Hash: '+c.createHash('sha256').update(k).digest('hex'))"
```

Keep the key in a password manager; it is only shown once. Add `<label>:<hash>` to `SHOPPING_API_KEYS` in the hosting provider's environment variables, separated by a comma from any keys already there, for example `chatgpt:<hash>`, then redeploy.

### 2. ChatGPT

1. Create a custom GPT and keep it private (Only me). Anyone who can use the GPT can add to the list.
2. Under Actions, create a new action and paste in the schema below, with `<site>` filled in.
3. Set Authentication to API Key, type Bearer, and paste in the key.
4. Add instructions such as: "When I ask to add things to the shopping list, call addItems with one short item per entry. If I name a list, such as Hardware, pass its name as list, spelt as I said it. You cannot see the lists, so don't say whether a list exists or whether something was already on it."

```yaml
openapi: 3.1.0
info:
  title: Shopping list
  version: 1.0.0
servers:
  - url: https://<site>
paths:
  /api/shopping:
    post:
      operationId: addItems
      summary: Add items to the shopping list
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              additionalProperties: false
              required: [items]
              properties:
                items:
                  type: array
                  minItems: 1
                  maxItems: 20
                  items:
                    type: string
                    minLength: 1
                    maxLength: 255
                list:
                  type: string
                  maxLength: 50
                  description: The name of an extra list. Leave out for the main list.
      responses:
        "200":
          description: The items were accepted
        "429":
          description: Too many items have been added recently
components:
  schemas: {}
  securitySchemes:
    bearer:
      type: http
      scheme: bearer
security:
  - bearer: []
```

### 3. Other services

Anything that can send a POST with a Bearer header and a JSON body works:

```bash
curl -X POST https://<site>/api/shopping \
  -H "Authorization: Bearer <key>" \
  -H "Content-Type: application/json" \
  -d '{"items": ["Milk", "Eggs"]}'
```

In an iPhone Shortcut, use Get Contents of URL with the method POST, a header `Authorization` set to `Bearer <key>`, and a JSON request body with an `items` array of text. Store the key in the shortcut only, and don't share the shortcut once the key is in it.

### 4. Turning a key off

Remove its `label:hash` pair from `SHOPPING_API_KEYS` and redeploy. Other keys keep working. If a key may have leaked, do this first, then make a new one.
