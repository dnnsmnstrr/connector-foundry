# Licences

What you may do with a part you export: print it, change it, share it, sell it. Each licence in
the catalogue in plain words, and which parts carry it. Back to the [README](../README.md).

Connector Foundry is free, and its own code is MIT. Many parts, though, are built on other
people's designs and libraries, and each of those keeps the licence its author chose. That licence
decides what you may do with the file you export and with what you print from it. The app's own
licence does not.

This page is a summary to help you find your way, not legal advice, and it does not replace the
licence texts it links to. The part-by-part reasons are in the README's
["Licensing"](../README.md#licensing); every part's entry in the catalogue names its licence and
its source. In the app, the licence of what you are about to download is under the **Export**
heading in each tab's sidebar, and it links back here.

## The short version

| Licence | Parts | Sell prints or files? | Credit the designer? | Share changes under the same licence? |
| --- | --- | --- | --- | --- |
| [MIT](#mit) | 33 | Yes | Only when you pass on the source | No |
| [BSD 3-Clause](#bsd-3-clause) | 2 | Yes | Only when you pass on the source | No |
| [Apache 2.0](#apache-20) | 1 | Yes | Only when you pass on the source | No |
| [CC BY 4.0](#cc-by-40) | 6 | Yes | Yes | No |
| [CC BY-SA 4.0](#cc-by-sa-40) | 2 | Yes | Yes | Yes |
| [CC BY-NC 4.0](#cc-by-nc-40) | 3 | No | Yes | No |
| [CC BY-NC-SA 4.0](#cc-by-nc-sa-40) | 15 | No | Yes | Yes |

Printing any part for yourself, at home or at work, is fine under every one of these.

## What the words mean

- **Attribution (BY).** When you share the part, a changed version of it or a photo of your print
  on a model site, say who designed it, link to the source and name the licence. One line is
  enough: "openGrid by David D, CC BY-NC-SA 4.0, generated with Connector Foundry".
- **NonCommercial (NC).** You may not use the part mainly to earn money. Selling the file, selling
  prints of it and putting it into a product you sell are all out. Printing it for your own
  workshop is in, and so is printing one for a friend at the cost of the filament. If you want to
  sell, ask the designer: several of them offer a commercial licence.
- **ShareAlike (SA).** If you change the part and share the result, the result carries the same
  licence. You cannot take a ShareAlike part, add to it, and publish that under stricter or looser
  terms.
- **Permissive** (MIT, BSD, Apache). Do what you like, including selling. Keep the copyright
  notice with the source code if you pass the source on.

## When you combine parts

A part made on the Bench or in the Holes tab is one object, so the strictest licence among its
pieces applies to all of it:

- Anything fused onto a NonCommercial part, or with a NonCommercial socket cut into it, is
  NonCommercial too.
- Anything fused onto a ShareAlike part, or with a ShareAlike cutout in it, is shared under that
  same licence.
- Two parts that are bolted together and printed separately stay two parts, each under its own
  licence.

A Gridfinity base (MIT) fused to a GoPro mount (MIT) is MIT. The same base fused to a DeckMate
Outie (CC BY-NC) is CC BY-NC as a whole.

## The licences

### MIT

Do anything, including selling prints and files. Keep the copyright and licence notice when you
pass on the source code. [Licence text](https://opensource.org/license/mit).

Everything not listed below: Gridfinity, GoPro, Skådis, Multiboard, MOLLE, MagSafe, Flic, the camera
parts (Arca-style plate and clamp, tripod socket, cold shoe, ball joint, rod clamp, spigot), the
bike parts, the VESA plate, the DIN rail clip, the Picatinny rail and clip, the Honeycomb Storage
Wall insert, the BitBeam axle, the 2020 fittings, the plain plates, posts and dovetails, and Connector
Foundry's own code.

### BSD 3-Clause

The same freedoms as MIT. It adds that you may not use the author's name to promote what you
make. [Licence text](https://opensource.org/license/bsd-3-clause).

`bitbeam/beam`, `bitbeam/plate`.

### Apache 2.0

The same freedoms as MIT. If you pass on changed source code, say that you changed it.
[Licence text](https://www.apache.org/licenses/LICENSE-2.0).

`extrusion2020/rail`.

### CC BY 4.0

Use it for anything, selling included, as long as you credit the designer.
[Summary](https://creativecommons.org/licenses/by/4.0/) and
[licence text](https://creativecommons.org/licenses/by/4.0/legalcode).

`opengrid/openconnect`, `opengrid/multiconnect` (mitufy), `hsw/wall` (Xander, EdwinEesting, geru),
`goews/tile`, `goews/hanger` (MrExo3D), `basics/bolt` (mitufy and MrExo3D).

### CC BY-SA 4.0

Use it for anything, selling included. Credit the designer, and share anything you build on it
under CC BY-SA too. [Summary](https://creativecommons.org/licenses/by-sa/4.0/) and
[licence text](https://creativecommons.org/licenses/by-sa/4.0/legalcode).

`klippt/base`, `klippt/clip_mount` and the Holes tab's KLIPPT channel (KLIPPT by FH).

### CC BY-NC 4.0

Personal and other non-commercial use only. Credit the designer.
[Summary](https://creativecommons.org/licenses/by-nc/4.0/) and
[licence text](https://creativecommons.org/licenses/by-nc/4.0/legalcode).

`deckmate/innie`, `deckmate/outie`, `deckmate/universal` and the Holes tab's DeckMate socket
(Mechanism).

### CC BY-NC-SA 4.0

Personal and other non-commercial use only. Credit the designer, and share anything you build on
it under CC BY-NC-SA too. [Summary](https://creativecommons.org/licenses/by-nc-sa/4.0/) and
[licence text](https://creativecommons.org/licenses/by-nc-sa/4.0/legalcode).

- `opengrid/board`, `opengrid/snap` (openGrid by David D; OpenSCAD by BlackjackDuck and
  metasyntactic). One exception in your favour: upstream licenses the tiles its code generates
  under CC BY, so a printed board is not held to NonCommercial. The code is.
- `underware/i_channel_base`, `underware/i_channel_top`, `underware/l_channel_base`,
  `underware/l_channel_top`, `underware/opengrid_i_channel`, `underware/opengrid_l_channel`
  (Underware by Hands on Katie and BlackjackDuck; the openGrid version by David D and Pedro
  Leite).
- `modgrid/grid`, `modgrid/connector`, `modgrid/bit_holder` (MOD-GRID by 3dedc).
- `soldr/base` (SOLDR by soldr.pro).
- `bitbeam/pin`, `bitbeam/pin-joint`, `bitbeam/half-pin` (BitBeam).

## Questions that come up

**Can I sell prints on Etsy or at a market?** Parts under MIT, BSD, Apache, CC BY and CC BY-SA:
yes, with credit where the licence asks for it. Parts under an NC licence: no, unless the designer
gives you permission.

**Can I upload my export to Printables or MakerWorld?** Yes, for every part. Credit the designer,
pick the same licence on the upload form for a ShareAlike part, and pick a non-commercial licence
for an NC part. Model sites' reward points are generally not treated as selling, but each
designer's view is their own; ask if you are unsure.

**Can I use a part at work?** Printing a mount for your own desk or workshop is use, not sale.
Building NC parts into a product or a paid service is commercial.

**Is Connector Foundry itself free to use commercially?** The app and its code are MIT, so yes.
What the licence of a part restricts is that part.

**I am a designer and something here is wrong.** Please
[open an issue](https://github.com/dnnsmnstrr/connector-foundry/issues/new/choose). A part that
credits you wrongly or that you do not want here gets fixed or removed.
