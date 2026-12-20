# Zombie কীভাবে player-এর দিকে যায়: সহজ বাংলা পাঠ

এই লেখার পাশে [মূল ফাইল `lib/zombie-pursuit.ts`](../lib/zombie-pursuit.ts) খুলে পড়ুন। নিচের সারণিতে ফাইলের ১–৬১ নম্বর প্রতিটি লাইন বোঝানো হয়েছে। ফাঁকা লাইন ও বন্ধনীগুলোও বাদ দেওয়া হয়নি।

এই ফাইলের কাজ দুটি: Python-কে পথ খোঁজার জন্য শুরুর ও শেষের ঘর দেওয়া, তারপর Python-এর ফেরত দেওয়া পথ সঠিক zombie-কে দেওয়া। পথ খোঁজার অ্যালগরিদম আছে [Python-এর `ai.py`](../public/python/ai.py)-এ। Zombie-কে বাস্তবে সরায় [simulation](../lib/simulation.ts); কখন নতুন পথ চাইতে হবে এবং কোন mission-এর উত্তর গ্রহণ করতে হবে, তা ঠিক করে [controller](../components/game/GameController.tsx)।

## আগে কয়েকটি শব্দ বুঝি

| শব্দ | সহজ অর্থ |
|---|---|
| `Cell` | মানচিত্রের একটি ঘর: `[row, column]`, অর্থাৎ `[সারি, কলাম]`। |
| `x`, `z` | গেমের জগতে অবস্থানের মাপ। `x` কলামের দিকে এবং `z` সারির দিকে অবস্থান বোঝায়। এগুলো সরাসরি ঘরের নম্বর নয়। |
| `cell(x, z)` | জগতের অবস্থানকে মানচিত্রের ঘরে বদলায়। বর্তমান কোডে ফল `[Math.round(z / UNIT), Math.round(x / UNIT)]`; `UNIT` হলো ৩। |
| array | ক্রমানুসারে রাখা মানের তালিকা, যেমন `[[2, 7], [2, 6]]`। |
| index | তালিকায় কোনো মানের অবস্থানের নম্বর। প্রথমটির index `0`, দ্বিতীয়টির `1`। |
| object | নামসহ তথ্যের সমষ্টি। একটি zombie object-এ অবস্থান, `path`, `step` ইত্যাদি থাকে। |
| reference | একই object-কে বোঝানোর সংযোগ। দুটি তালিকা একই zombie object-এর reference রাখতে পারে। |
| type | কোন তথ্যের আকার কেমন হবে, তার TypeScript বর্ণনা। এটি নিজে zombie সরায় না বা পথ খোঁজে না। |
| `path` | পরপর যে ঘরগুলোতে যেতে হবে, তাদের তালিকা। সফল Python পথের মধ্যে শুরুর ও শেষের ঘরও থাকে। |
| waypoint | `path`-এর একটি ঘর, যার কেন্দ্রের দিকে zombie যাবে। |
| `step` | এখন `path`-এর কোন index-এর ঘরের দিকে যেতে হবে। `path[step]` সেই waypoint। |
| `start` / `goal` | Python-এর পথ খোঁজার শুরুর ঘর / শেষের ঘর। এখানে `goal` হলো player-এর ঘর। |
| batch | একসঙ্গে প্রস্তুত করা একাধিক zombie-এর পথ চাওয়ার তথ্য। |
| snapshot | কোনো এক সময়ের তথ্য কপি করে রাখা। পরে চলমান গেমের তথ্য বদলালেও ওই কপি বদলায় না। |
| live state | গেমের বর্তমান তথ্য, যা চলার সময় বদলাতে পারে। |

`agents` তালিকার zombie object-গুলো live object। কিন্তু `starts` ও `requests`-এর ঘরের সংখ্যাগুলো আলাদা করে কপি করা snapshot। এই পার্থক্যটি মনে রাখলে বাকি কোড বোঝা সহজ হবে।

## প্রতিটি লাইনের ব্যাখ্যা

| লাইন | কী আছে | সহজ ব্যাখ্যা |
|---:|---|---|
| 1 | ফাইলের কাজের মন্তব্য | এই ফাইল zombie থেকে player পর্যন্ত পথ চাওয়ার তথ্য তৈরি করে এবং উপযুক্ত Python পথ গ্রহণ করে। মন্তব্য নিজে চলে না। |
| 2 | `import type { Cell, PathRequest, SearchResult }` | ঘর, পথ চাওয়ার তথ্য ও Python-এর ফলাফলের TypeScript বর্ণনা আনে। শুধু type আনার কারণে এখানে worker চালু হয় না। |
| 3 | `import type { Zombie }` | zombie object-এর তথ্যের আকার আনে। এটি নতুন zombie তৈরি করে না। |
| 4 | `import { cell }` | জগতের `x, z` অবস্থানকে `[row, column]` ঘরে বদলানোর আসল function আনে। |
| 5 | ফাঁকা লাইন | import-এর অংশ ও পরের অংশ আলাদা করেছে; কোনো কাজ চালায় না। |
| 6 | `ZOMBIE_REPLAN_INTERVAL = 0.85` | নতুন zombie পথ চাওয়ার ব্যবধানের মান রাখে। controller এই মান ব্যবহার করে; এই লাইন একা কোনো timer চালায় না। `export` থাকায় অন্য ফাইল মানটি নিতে পারে। |
| 7 | ফাঁকা লাইন | ব্যবধানের মান ও batch-এর type আলাদা করেছে। |
| 8 | `export type PursuitBatch = {` | একটি batch-এ কোন কোন তথ্য থাকবে, তার TypeScript বর্ণনা শুরু করে। এখানে এখনই কোনো batch object তৈরি হচ্ছে না। |
| 9 | `agents: Zombie[]` | batch-এর zombie-গুলোর তালিকা থাকবে। একই zombie object-এর reference রেখে পরে ফলাফলের সঙ্গে মিল করা হবে। |
| 10 | `starts: Cell[]` | প্রতিটি zombie-এর জন্য পথ চাওয়ার সময় যে শুরুর ঘর নেওয়া হয়েছিল, তার কপি থাকবে। |
| 11 | `requests: PathRequest[]` | Python-কে দেওয়ার জন্য প্রতিটি zombie-এর `start` ও `goal` থাকবে। পুরো zombie object পাঠাতে হয় না। |
| 12 | `};` | `PursuitBatch` type-এর বর্ণনা শেষ করে। |
| 13 | ফাঁকা লাইন | type-এর অংশ ও function-এর অংশ আলাদা করেছে। |
| 14 | `getPursuitStart(zombie: Zombie): Cell` | একটি zombie নিয়ে পথ খোঁজার শুরুর ঘর ফেরত দেওয়া function শুরু করে। `: Cell` হলো ফেরত আসা তথ্যের type। |
| 15 | `const nextWaypoint = zombie.path[zombie.step]` | zombie এখন যে waypoint-এর দিকে যাচ্ছে, সেটি পড়ে। পথ ফুরিয়ে গেলে বা খালি থাকলে এখানে waypoint পাওয়া যায় না। |
| 16 | `if (nextWaypoint) {` | waypoint আছে কি না পরীক্ষা করে। থাকলে এই block-এর কাজ হবে। |
| 17 | বর্তমান অংশ শেষ করার মন্তব্য | নতুন পথ যেন চলমান অংশের শেষের ঘর থেকে শুরু হয়, তার কারণ বোঝায়। এই মন্তব্য নিজে zombie সরায় না। |
| 18 | `return [nextWaypoint[0], nextWaypoint[1]]` | ওই waypoint-এর row ও column দিয়ে নতুন array বানিয়ে ফেরত দেয়। ফলে ফেরত পাওয়া array বদলালে live `zombie.path`-এর ঘর বদলায় না। `return` এখানেই এই function-এর কাজ শেষ করে। |
| 19 | `}` | waypoint থাকলে চলা `if` block শেষ করে। |
| 20 | `return cell(zombie.x, zombie.z)` | waypoint না থাকলে zombie-এর বর্তমান জগতের অবস্থানকে ঘরে বদলে ফেরত দেয়। `x` ও `z` সরাসরি `[row, column]` হিসেবে বসানো হয় না। |
| 21 | `}` | `getPursuitStart` function শেষ করে। |
| 22 | ফাঁকা লাইন | শুরুর ঘর বাছা ও batch তৈরি আলাদা করেছে। |
| 23 | `export function createPursuitBatch(` | zombie-গুলোর জন্য একসঙ্গে পথ চাওয়ার তথ্য তৈরির function শুরু করে। input-গুলো পরের লাইনে লেখা। |
| 24 | `zombies: Zombie[]` | প্রথম input হিসেবে zombie-গুলোর তালিকা নেয়। |
| 25 | `playerCell: Cell` | দ্বিতীয় input হিসেবে player-এর `[row, column]` ঘর নেয়। এই function নিজে player কোথায় আছে তা খুঁজে বের করে না। |
| 26 | `): PursuitBatch {` | input-এর তালিকা শেষ করে, ফলের type `PursuitBatch` জানায় এবং function-এর কাজ শুরু করে। |
| 27 | `const agents = zombies.slice()` | zombie তালিকার নতুন array বানায়। কিন্তু ভেতরের zombie object-গুলো কপি হয় না; পুরোনো ও নতুন তালিকা একই object-গুলোকে ধরে রাখে। |
| 28 | `const starts = agents.map(getPursuitStart)` | প্রতিটি zombie-এর জন্য `getPursuitStart` চালায় এবং ফেরত আসা ঘরগুলো একই ক্রমে `starts` তালিকায় রাখে। |
| 29 | `const requests = starts.map<PathRequest>((start) => ({` | প্রতিটি শুরুর ঘর দিয়ে একটি request object বানানো শুরু করে। `<PathRequest>` TypeScript-কে ওই object-এর প্রত্যাশিত আকার জানায়। |
| 30 | `start: [start[0], start[1]]` | request-এর শুরুর ঘর আলাদা array-এ কপি করে। তাই request-এর array বদলালে `batch.starts`-এর snapshot বদলায় না। |
| 31 | `goal: [playerCell[0], playerCell[1]]` | player-এর তখনকার ঘর কপি করে request-এর শেষের ঘর বানায়। প্রতিটি request নিজস্ব array পায়; পরে player নড়লেও ওই পুরোনো goal বদলায় না। |
| 32 | `}));` | request object, arrow function-এর expression এবং `map` call শেষ করে। সব request নিয়ে `requests` array তৈরি হয়। |
| 33 | `return { agents, starts, requests }` | তিনটি তালিকা এক object-এ রেখে caller-কে দেয়। এটি সংক্ষেপে `{ agents: agents, starts: starts, requests: requests }` লেখার সমান। |
| 34 | `}` | `createPursuitBatch` function শেষ করে। |
| 35 | ফাঁকা লাইন | request তৈরি ও ফলাফল বসানোর কাজ আলাদা করেছে। |
| 36 | `export function applyPursuitResults(` | Python থেকে আসা ফল zombie-গুলোর মধ্যে বসানোর function শুরু করে। |
| 37 | `batch: PursuitBatch` | কোন zombie ও শুরুর ঘরগুলোর জন্য request করা হয়েছিল, সেই পুরোনো batch নেয়। |
| 38 | `currentZombies: Zombie[]` | গেমে এখন থাকা zombie-গুলোর তালিকা নেয়। Python কাজ করার সময় কিছু zombie মারা যেতে পারে। |
| 39 | `results: SearchResult[]` | Python থেকে পাওয়া ফলাফলের তালিকা নেয়। এগুলোর ক্রম request-এর ক্রমের সঙ্গে মিলবে। |
| 40 | `): void {` | function-এর কাজ শুরু করে। `void` জানায় যে caller-এর ব্যবহারের জন্য কোনো return value নেই; functionটি গ্রহণযোগ্য zombie object বদলায়। |
| 41 | `if (results.length !== batch.agents.length) {` | ফলাফলের সংখ্যা ও request করা zombie-এর সংখ্যা মেলে কি না দেখে। `!==` মানে সমান নয়। |
| 42 | `throw new Error(...)` | সংখ্যা না মিললে error তোলে। তখন এই function আর এগোয় না; নিচের কোনো zombie-এর পথও বদলানো হয়নি। controller-এর Promise chain এই error ধরতে পারে। |
| 43 | `}` | ফলাফলের সংখ্যা পরীক্ষার `if` শেষ করে। |
| 44 | ফাঁকা লাইন | সংখ্যা পরীক্ষা ও প্রতিটি zombie-তে ফল বসানোর অংশ আলাদা করেছে। |
| 45 | `batch.agents.forEach((zombie, index) => {` | batch-এর প্রতিটি zombie নিয়ে কাজ শুরু করে। `index` দিয়ে ওই zombie-এর পুরোনো start এবং Python ফল খুঁজে নেওয়া হবে। |
| 46 | সরানো zombie-এর মন্তব্য | মারা যাওয়া বা নতুন wave-এ বদলে যাওয়া পুরোনো zombie-কে নতুন পথ না দেওয়ার কারণ বোঝায়। |
| 47 | `if (!currentZombies.includes(zombie)) return` | একই zombie object এখনও বর্তমান তালিকায় আছে কি না দেখে। না থাকলে শুধু এই zombie-এর callback থামে; `forEach` পরের zombie নিয়ে চলতে থাকে। একই `id`-এর নতুন object থাকলেই মিলবে না। |
| 48 | ফাঁকা লাইন | zombie এখনও আছে কি না দেখা ও তার অবস্থান মেলানো আলাদা করেছে। |
| 49 | `const currentStart = getPursuitStart(zombie)` | zombie-এর এখনকার পথের উপযুক্ত শুরুর ঘর আবার পড়ে। এটি বর্তমান তথ্য। |
| 50 | `const requestedStart = batch.starts[index]` | একই zombie-এর জন্য আগে রেখে দেওয়া শুরুর ঘরের snapshot পড়ে। এটি পুরোনো তথ্য। |
| 51 | `if (` | এখনকার ও পুরোনো শুরুর ঘর আলাদা কি না, তার বহু লাইনের শর্ত শুরু করে। |
| 52 | row তুলনা এবং `অথবা` | row বদলেছে কি না দেখে। লাইনের শেষে থাকা দুটি vertical bar-এর operator-এর অর্থ `অথবা`: row বা column যেকোনো একটি বদলালেই শর্ত সত্য হবে। |
| 53 | column তুলনা | column বদলেছে কি না দেখে। array-এর `[0]` হলো row, `[1]` হলো column। |
| 54 | `) {` | শর্ত লেখা শেষ করে। শুরুর ঘর বদলে গেলে এই block চালাবে। |
| 55 | `return` | পুরোনো শুরুর ঘরের জন্য আসা পথ এই zombie-কে দেয় না। শুধু এই zombie বাদ যায়; পরের batch তার নতুন ঘর থেকে পথ চাইতে পারবে। |
| 56 | `}` | শুরুর ঘর বদলে গেলে বাদ দেওয়ার `if` শেষ করে। |
| 57 | ফাঁকা লাইন | যাচাই শেষ ও গ্রহণযোগ্য পথ বসানোর অংশ আলাদা করেছে। |
| 58 | `zombie.path = results[index].path` | ওই zombie-এর Python পথ তার `path`-এ বসায়। এখানে পথের array নতুন করে কপি হয় না। Python পথ না পেয়ে `[]` দিলে পুরোনো পথ খালি হয়। |
| 59 | `zombie.step = 0` | নতুন পথের প্রথম waypoint থেকে অনুসরণ করতে index `0` করে। এটি zombie-এর `x, z` বদলায় না; চলাচল পরে simulation করে। |
| 60 | `});` | একটি zombie-র callback block এবং পুরো `forEach` call শেষ করে। |
| 61 | `}` | `applyPursuitResults` function শেষ করে। |

## ছোট উদাহরণ: তথ্য কখন কপি হয়

এটি শুধু শেখার জন্য ধরা একটি উদাহরণ। এটি gameplay log, benchmark বা মাপা ফল নয়।

ধরি zombie-এর পুরোনো তথ্য:

```ts
path = [[2, 7], [2, 6], [2, 5]];
step = 1;
x = 20;
z = 6;
playerCell = [2, 2];
```

`UNIT = 3` হলে zombie-এর বর্তমান অবস্থানের ঘর `[2, 7]`। কিন্তু তার পরের waypoint `path[1]`, অর্থাৎ `[2, 6]`। নতুন পথের শুরু হিসেবে function এই waypoint-টিই নেবে, যাতে zombie আগে চলমান অংশ শেষ করতে পারে। ওই ঘরের কেন্দ্রের জগতের অবস্থান `x = 18`, `z = 6`।

তাই এক zombie-এর batch-এ থাকবে:

```ts
starts = [[2, 6]];
requests = [
  { start: [2, 6], goal: [2, 2] },
];
```

`agents[0]` আসল zombie object-কেই বোঝায়। কিন্তু `starts[0]`, `requests[0].start` এবং `requests[0].goal`-এর ঘরের array আলাদা কপি। ফলে player অন্য ঘরে চলে গেলেও এই request-এর goal `[2, 2]`-ই থাকবে। একইভাবে live waypoint বদলালে পুরোনো `starts[0]` বদলে যায় না।

শুধু উদাহরণের জন্য ধরি এই ঘরগুলোর মাঝের পথ বাধাহীন, প্রতিটি ঘরে ঢোকার খরচ সমান, এবং Python ফেরত দিল:

```ts
results[0].path = [[2, 6], [2, 5], [2, 4], [2, 3], [2, 2]];
```

উত্তর এলে তিনটি পরিস্থিতি হতে পারে:

| তখনকার অবস্থা | function কী করবে |
|---|---|
| একই zombie এখনও আছে এবং তার পরের waypoint এখনও `[2, 6]` | Python পথ বসাবে এবং `step = 0` করবে। simulation প্রথমে `[2, 6]`-এর কেন্দ্র পর্যন্ত বাকি অংশ চলবে। |
| zombie এগিয়ে গেছে; এখন পরের waypoint `[2, 5]` | পুরোনো start `[2, 6]` আর মেলে না, তাই এই উত্তর বসাবে না। |
| zombie মারা গেছে বা তার জায়গায় অন্য object এসেছে | `currentZombies.includes(zombie)` মেলে না, তাই পুরোনো zombie বাদ যাবে। |

এখানে `currentZombies`-এর ক্রম বদলালেও ফলাফল অদলবদল হয় না। function পুরোনো `batch.agents`-এর ক্রমে চলে এবং একই index-এর `results` ব্যবহার করে। বর্তমান তালিকাটি শুধু ওই object এখনও আছে কি না যাচাই করতে ব্যবহার করে।

## পুরো কাজের দায়িত্ব কার

| অংশ | দায়িত্ব |
|---|---|
| `GameController.tsx` | শুরুতে এবং পরে অন্তত ০.৮৫ simulation সেকেন্ড ব্যবধানে zombie পথ চায়। আগের zombie batch শেষ না হলে নতুনটি চায় না। পুরোনো mission বা বন্ধ controller-এর উত্তর বাদ দেয়। |
| `lib/zombie-pursuit.ts` | request-এর ঘর প্রস্তুত করে; ফেরত আসা পথ কোন zombie নিতে পারবে তা দেখে। এখানে Python চালানো, search করা বা zombie সরানো হয় না। |
| `lib/ai.ts` ও `public/ai-worker.js` | request Python-এ পাঠায়, ফলের সংখ্যা ও আকার পরীক্ষা করে এবং ফেরত দেয়; worker চালু হওয়া বা যোগাযোগের error-ও সামলায়। |
| `public/python/ai.py` | নির্বাচিত অ্যালগরিদম দিয়ে আসল পথ খোঁজে। সাধারণ ব্যর্থ search-এর ফল খালি পথ; worker-এর যোগাযোগ ব্যর্থ হওয়া আলাদা error। |
| `lib/simulation.ts` | `path[step]` ধরে zombie সরায়, collision পরীক্ষা করে, ঘরের কেন্দ্রে পৌঁছালে পরের waypoint নেয় এবং আক্রমণ সামলায়। |

এখানে ০.৮৫ হলো simulation-এর সময়, ঘড়ি ধরে প্রতি ০.৮৫ সেকেন্ডে নিশ্চিতভাবে উত্তর পাওয়ার প্রতিশ্রুতি নয়। Python কাজ শেষ হতে সময় লাগতে পারে। এই module-এর সংখ্যা পরীক্ষা আবার সব ধরনের ফল যাচাইও নয়; controller ও worker-এর বাকি পরীক্ষাগুলোও দরকার।

Zombie player-কে দেখতে বা শুনতে পেয়ে তার অবস্থান আন্দাজ করছে না। controller সরাসরি player-এর ঘর দেয়। দৃষ্টি, শব্দ বা perception range যোগ করা হলে সেটি আলাদা gameplay পরিবর্তন হবে।

নিজে কোড বোঝার সময় তিনটি প্রশ্ন করুন: **কোন তথ্য এখনকার? কোন তথ্য আগে কপি করা? এই function কি শুধু তথ্য বদলাচ্ছে, নাকি সত্যিই zombie সরাচ্ছে?** এই পার্থক্যগুলোই এই refactor-এর মূল বিষয়।
