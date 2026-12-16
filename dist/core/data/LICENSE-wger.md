# Exercise data attribution and licenses

This directory contains a normalized snapshot of public wger exercise data, 24 individually licensed images and 62 Pulse catalog presets. It contains no wger application code.

Per-record attribution is embedded in `catalog.json` and `catalog-data.js`: `licenses[]` identifies each text's author, original source, license and whether modified; `images[]` separately identifies image authors, original sources and licenses. Preserve these fields and make them accessible when displaying or redistributing the content. The snapshot manifest records retrieval date and hashes.

Accepted upstream licenses:

- [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): attribution, license link and indication of changes.
- [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/): attribution, license link and changes; distributed adaptations remain subject to the applicable ShareAlike terms.
- [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The upstream licenses, rather than a blanket repository license, govern these records and images. Pulse's normalization adaptations of each wger text are distributed under the same license identified for that text. Normalization strips HTML, maps classifications, selects translations and infers editable measurement types. Original URLs and attribution remain in each record. No endorsement by the authors is implied. Pulse presets originate in project commit `2b93cda`; they are identified separately as provider `pulse` and are not represented as wger material. No free-exercise-db images or records are included.
