# Pattern MCP

Open-source, local toolkit for agent-assisted garment patternmaking. The agent turns a garment brief into measurements and design options, calls deterministic patternmaking tools, checks the resulting geometry, and exports cutting patterns. No image generator is involved in drafting.

## Status — 0.1.0 experimental

| Route | Output | Status |
| --- | --- | --- |
| Toy drop-shoulder shirt | Parametric JSON, checks, SVG, DXF, 1:1 PDF | Prototype; straight-edge panels, straight collar band, physical fitting required |
| Adult button-down shirt (FreeSewing Simon) | SVG, settings and upstream warnings | Real upstream engine; short sleeves available, standard stand collar (not a camp collar) |

The two routes are intentionally distinct. The experimental toy block does not substitute for a human garment construction system. Neither route has had a physical fitting in this project. The toy model checks only declared seam lengths and polygon integrity; the Simon adapter has no independent seam checker yet.

**Quick demo:** [toy pattern PDF](examples/output/pattern.pdf) and [geometric checks](examples/output/checks.json). The chest was not supplied in the toy brief; the example explicitly assumes 140 mm, equal to belly circumference. No personal data is required to run this project.

## Install

Requires Node.js 22+. No API key, account or network is required when running after dependency installation.

```sh
git clone https://github.com/proovcme/pattern-mcp.git
cd pattern-mcp
npm ci
npm test
npm run demo
```

MCP configuration (stdio):

```json
{
  "mcpServers": {
    "pattern-mcp": {
      "command": "node",
      "args": ["/absolute/path/pattern-mcp/src/server.js"],
      "env": {"PATTERN_OUTPUT_DIR": "/absolute/path/local-patterns"}
    }
  }
}
```

Without an output directory, the MCP creates unique output folders in the system temp directory. The CLI writes to the user-specified destination.

## User workflow

1. Brief: garment category, style, fit, color, print, fabric type/stretch/width, and measurements. See [example intent](examples/intent.json).
2. Agent asks for missing measurements and selects a supported construction. Color and print are retained as intent, not hallucinated geometry.
3. Parametric engine makes the pattern from measurements and supported design options.
4. Validate seam interfaces/contours where supported; record upstream warnings.
5. Export 1:1 drawings, verify print scale, sew a toile and evaluate fit.

### MCP tools

| Tool | Purpose |
| --- | --- |
| `list_patterns` | Supported constructions and maturity |
| `get_required_measurements` | Toy measures and default options (mm) |
| `draft_pattern` | Toy block and semantic JSON |
| `inspect_pattern` | Toy panel metadata |
| `check_pattern` | Declared seam and contour checks |
| `export_pattern` | Toy JSON, report, SVG, DXF, PDF |
| `get_simon_spec` | Human shirt measurements and options |
| `draft_simon` | Draft human shirt into SVG and settings JSON |

The [agent skill](skills/pattern-design/SKILL.md) describes the workflow. Use actual measurements; do not silently substitute model presets.

## Model / architecture

```text
Garment brief + measurements + fabric
           |
           v
Agent (domain skills, chooses supported construction)
           |
           v
MCP -> pattern engines (toy block / FreeSewing)
           |
           v
Pattern model + seam interfaces + allowances
           |
           v
Geometric checks -> cutting files -> physical toile
```

The toy model stores millimetre coordinates, named seam sequences and explicit matching pairs, cutting contours, grain direction and cut counts. Its short sleeves have straight attachment edges; the collar is a simplified band rather than a Hawaiian camp collar. The model uses a common side seam length to reconcile front/back length. The sample is an engineering test, not a production-ready sewing pattern.

The toy PDF has a separate full-scale A4 page per panel (larger custom size if necessary; no automatic A4 tiling), a 20 mm calibration line, and cut quantities. Print at actual size, not "fit to page." DXF uses millimetres and separate CUT/SEAM/GRAIN layers; no apparel-specific AAMA/ASTM DXF semantics yet.

## Roadmap

- Camp / convertible collar and relaxed Hawaiian shirt construction, with test garments.
- Explicit material model, ease and shrinkage planning.
- Curved seam matching, seam walk, notches, darts and graded patterns.
- GarmentCode / PyGarment adapter for stitch graphs and 3D assembly.
- Print tiling and apparel-specific DXF interoperability.
- Fabric nesting with grain direction, nap and print repeat constraints.
- Regression fixtures from measured, physically sewn garments.

## Credits and license

Pattern MCP source is MIT. FreeSewing Simon is designed and coded by Joost De Cock and provided by the FreeSewing project (MIT): https://freesewing.dev/ and https://codeberg.org/freesewing/freesewing. The prototype toy construction is independent. GarmentCode is a planned integration, not installed or claimed as functioning: https://github.com/maria-korosteleva/GarmentCode. Third-party dependencies retain their own licenses.
