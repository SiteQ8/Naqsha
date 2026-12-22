<!-- logo -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/about/logo-dark.svg">
    <img src="docs/about/logo.svg" height="84" alt="Naqsha">
  </picture>
</p>
<!-- /logo -->

# Naqsha | نقشة

Naqsha draws a system from a few lines of text. Write its nodes and arrows and you get a diagram you can pan, search and trace: click a node, and everything it reaches and everything that reaches it lights up. It runs in the browser, and on the command line it puts the same diagram in one HTML file that opens anywhere. It has no dependencies.

Open it at **https://siteq8.github.io/Naqsha/**. Nothing you type leaves your browser.

![The page of Naqsha, with the source of a payments platform on the left and its diagram on the right](docs/screenshot.png)

## A source and its diagram

```
title Payments platform
direction LR

group edge "Edge"
group core "Core services"

node users "Users" shape=actor
node cdn "CDN" group=edge
node api "API gateway" group=edge
node auth "Auth service" group=core
node orders "Orders service" group=core
node db "PostgreSQL" shape=store group=core
node cache "Redis" shape=store group=core
node bus "Event bus" shape=queue group=core

edge users -> cdn "https"
edge cdn -> api "cache miss"
edge api -> auth "verify token"
edge api -> orders "place order"
edge orders -> db "read and write"
edge orders -> cache "read through"
edge orders -> bus "emit events"
edge bus -> orders "retry"
```

This is what it draws, after a click on the orders service:

![The payments platform with the path of the orders service lit and the rest dimmed](docs/trace.png)

The source is plain text, so it can live in the repository beside the code and change in the same commit.

## The language

Every line is one statement, and anything after a hash is a comment. `title` names the diagram and `type` picks one of three kinds. Labels go in double quotes.

### Graph

The type when none is named: an architecture, service dependencies, a pipeline.

| Statement | What it does |
|---|---|
| `node api "API"` | A box. Add `group=` to put it in a frame and `shape=` for another shape: `round`, `store`, `queue`, `actor` or `diamond`. |
| `edge api -> db "queries"` | An arrow, with a label if you want one. `api -> db` is enough, and a node named only in an arrow is created for you. |
| `group core "Core"` | A frame around the nodes that name it. |
| `group lab "Laboratory" parent=ward` | A frame inside another. A parent that does not exist, or that would contain itself, is ignored. |
| `direction LR` | From left to right, the default. `TB` runs down the page, and `RL` from right to left, which suits Arabic labels. |

### Sequence

Calls between participants, with time running down the page. Start with `type sequence`.

```
type sequence
title Checkout
participant user "User"
participant web "Web app"
participant pay "Payments"
participant bank "Bank"
user -> web "click pay"
web -> pay "create charge"
pay -> bank "authorize"
bank --> pay "approved"
pay --> web "charge ok"
web -> web "write order"
note over web "idempotent"
web --> user "receipt"
```

![The checkout as a sequence](docs/sequence.png)

An arrow with one dash is a call. One with two dashes is a reply, or a message nobody waits for. A message to the same participant draws a small loop. With `direction RL` the first participant stands on the right.

### State machine

The states of an order, a job or a connection. Start with `type state`.

```
type state
title Order lifecycle
direction LR

initial draft
state draft "Draft"
state submitted "Submitted"
state approved "Approved"
state shipped "Shipped"
final delivered "Delivered"
final cancelled "Cancelled"

draft -> submitted "submit"
submitted -> approved "approve"
submitted -> draft "request changes"
submitted -> cancelled "cancel"
approved -> shipped "ship"
shipped -> delivered "deliver"
approved -> cancelled "cancel"
```

![The order as a state machine](docs/state.png)

A dot marks where it starts, and a second outline marks where it can end.

## The viewer

Every diagram has the same viewer, on the page and in a rendered file.

- Drag to move, and use the wheel or the buttons to zoom.
- Click a node to trace it. Click the background to clear.
- Search finds nodes by name.
- Theme switches between dark and light.
- Flow moves the dashes along every arrow, to show the direction while you present. It is off at first, and stays still for people who asked their system for less motion.
- Save gives an SVG, a PNG at twice the size, or a card. It is always the whole diagram.

In a rendered file the keyboard works too: `/` to search, `T` for the theme, `F` for flow, `+`, `-` and `0` to zoom, and `Escape` to clear.

## Command line

It needs Node 18 or newer and nothing else. Run it without installing:

```
npx github:SiteQ8/Naqsha render system.naqsha -o system.html
```

Or from a clone:

```
git clone https://github.com/SiteQ8/Naqsha.git
cd Naqsha
node bin/naqsha.mjs render examples/payments.naqsha -o payments.html
```

```
naqsha render <source> [-o out.html] [--theme dark|light]   one HTML file with the diagram and its viewer
naqsha diff <before> <after> [-o out.html]                  what changed between two graphs
naqsha card <source> [-o card.svg] [--theme dark|light]     a 1200 by 630 picture to share
naqsha example [-o file.naqsha]                             a source to start from
naqsha serve [--port 8300] [--open]                         the page, on this machine
naqsha version
```

### What changed between two versions

```
naqsha diff before.naqsha after.naqsha -o change.html
```

What was added is green, what was removed is red and dashed, and what was renamed is yellow. Both versions share one layout, so the drawing holds still while you switch between before, after and both. It works on graphs, and matches nodes by their id.

![Two versions of a platform compared: a cache and an event bus were added, and the direct call from the API to the worker was removed](docs/diff.png)

### A card to share

```
naqsha card system.naqsha -o card.svg
```

The colours are written on the shapes themselves, so the card looks right in tools that read no stylesheet.

![The payments platform as a card](docs/card.png)

## A guide for coding agents

[skill/SKILL.md](skill/SKILL.md) teaches a coding agent the language and the commands, so it can turn "draw this architecture" into a source and a rendered file.

## Limits

The layout is automatic. It is a good start and not a drawing made by hand, so split a large graph into two. Naqsha draws what you wrote: it does not look at a running system, and it passes no judgement on the design.

## Which tool for what

| You need | Use |
|---|---|
| A diagram, of any kind of system | Naqsha |
| To know where a design is weak | [Mimar](https://github.com/SiteQ8/Mimar), which reads a text as well and answers with threats and controls |
| To drag the parts into place rather than write them | [SecureArch](https://github.com/SiteQ8/SecureArch), a canvas in the browser |
| A design to begin with | [Bunyan](https://github.com/SiteQ8/Bunyan), which asks about the system and suggests the patterns it needs |

## The name

Naqsha is the Arabic and Urdu word for a map or a plan. The idea of turning a typed source into one HTML file you can explore comes from [Archify](https://github.com/tt-a1i/archify). Naqsha is a smaller, independent take on it.

<!-- about -->
## The author and the book

<a href="https://cyberingulf.3li.info/"><img src="docs/about/books-en.webp" width="360" align="right" alt="The two books standing side by side, the English textbook in front and the Arabic reference behind it"></a>

Naqsha is by [Ali AlEnezi](https://3li.info), a senior security architect in Kuwait who leads security architecture at one of the largest financial institutions in the country and chairs cybersecurity risk committees in the financial sector in Kuwait and the Arabian Gulf.

Its information is used to update his textbook, [Cybersecurity in the Gulf](https://cyberingulf.3li.info/). A figure drawn with Naqsha has a short text behind it. When the system a chapter describes changes, a line is edited and the figure is drawn again. It adds:

- A card payment drawn message by message, from the shop to the bank and back (chapter 9, Application Security and Open Banking)
- The architect’s question about any part, what an attacker could reach from it, answered by a click on the diagram (chapter 11, Security Architecture in Practice)
- An approved design beside the one that was built, with what was added or removed in colour (chapter 11, Security Architecture in Practice)

The [About page](https://siteq8.github.io/Naqsha/about/) shows where each of these lands in the book.

<br clear="both">

<div dir="rtl">

## عن الأداة والكتاب

<a href="https://gulfcyber.3li.info/"><img src="docs/about/books-ar.webp" width="360" align="left" alt="الكتابان واقفان جنبا إلى جنب، المرجع العربي في الأمام والكتاب الإنجليزي خلفه"></a>

نقشة أداة للمهندس الذي يريد مخططا يتغير مع نظامه، يكتب المكونات وما يصل بينها في بضعة أسطر، فترسمها مخططا يبحث فيه ويتتبع منه أثر كل مكون.

الأداة من إعداد [علي العنزي](https://3li.info)، وهو مهندس وقيادي في أمن المعلومات يقود هندسة الأمن في إحدى كبرى المؤسسات المالية في الكويت، ويرأس لجانا لمخاطر الأمن السيبراني في القطاع المالي في الكويت والخليج العربي.

تستخدم معلومات الأداة في تحديث كتابه [«المرجع الخليجي الشامل في الأمن السيبراني»](https://gulfcyber.3li.info/).

الشكل المرسوم بنقشة مصدره نص قصير، فإذا تغير النظام الذي يصفه الفصل عدل سطر فيه ورسم الشكل من جديد.

- عملية دفع مرسومة رسالة بعد رسالة، من المتجر إلى البنك ثم العودة (الفصل 9، أمن التطبيقات والتطوير الآمن)
- سؤال المعماري عن كل مكون: إن اخترق فإلى أين يصل المهاجم منه، وجوابه ضغطة على المخطط (الفصل 13، المعمارية الأمنية)
- التصميم المعتمد بجانب ما بني فعلا، وما زيد فيه أو حذف منه بلون يميزه (الفصل 13، المعمارية الأمنية)

في [صفحة عن الأداة](https://siteq8.github.io/Naqsha/about/ar/) موضع كل إضافة من فصول الكتاب.

<br clear="both">

</div>
<!-- /about -->

## License

MIT. See [LICENSE](LICENSE).
