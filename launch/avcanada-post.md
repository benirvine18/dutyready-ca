# AvCanada Launch Post (General Aviation / Employment)

**Tone:** Peer-to-peer Canadian pilot, zero hype, invites CARs 700 edge-case critique (AvCanada rewards technical accuracy and transparency).

---

**Subject:** Built a free offline CARs 700 duty/rest calculator (604/703/704/705) — looking for edge-case feedback

Hey everyone,

I'm a Canadian commercial pilot and got tired of juggling PDFs, Excel, and single-day lookup tables when checking CARs Subpart 700 legality or tracking rolling limits across operators.

I cleaned up my personal calculator into an offline-first web app called **DutyReady CA** (`dutyready.ca`):

- **Free forever (no login or credit card):** Single-day CARs **604 / 703 / 704 / 705** FDP & minimum rest calculator (`700.28`, split duty `700.50`, WOCL `700.51`, delayed report `700.52`, positioning `700.43`, UOC `700.63`, timezone rest `700.42`, and reserve `700.70`) with exact CARs clause citations shown on every result. Once you tap *Add to Home Screen* on iOS/Android, it works 100% offline in airplane mode.
- **Optional Pro (CA$39/yr Founding Pilot for first 100, regular CA$59/yr):** Rolling 7/28/90/365-day flight & duty gauges (including 33% reserve credit + multi-operator baseline hours for 703/704 → 705 transitions), client-side **FLICA `.ics` / CSV drop-in** (zero airline passwords or scraping), private user-entered company/CBA overlays, and a **CRA Form TL2 Part 2 meal & trip worksheet export** (with a built-in per-diem pre-check so you see immediately whether your U.S. transborder or 703/704 trips actually leave a net claim after employer per diems).

I unit-tested the CARs engine against Transport Canada AC 700-047 examples, but I'd really appreciate fellow 703/704/705 pilots trying to break it on weird edge cases (unacclimatized multi-timezone pairings, split-duty breaks, reserve callouts). Post any edge cases here and I'll verify and patch them.

*(Standard disclaimer: planning aid only—always verify final legality against Transport Canada CARs, your COM, and Crew Scheduling, and pair any TL2 Part 2 worksheet with your employer's signed Part 3.)*
