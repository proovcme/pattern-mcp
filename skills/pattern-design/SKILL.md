---
name: pattern-design
description: Draft and verify parametric sewing patterns using the Pattern MCP toolchain. Use for supported garment designs and individual measurements; never substitute a generated image for a pattern.
---
# Workflow
1. Establish garment type, intended body (human, doll, plush), fabric, stretch, ease and seam allowances. Record dimensions in millimetres. Distinguish body measurements from finished dimensions and seam allowances.
2. Call list_patterns and get_required_measurements. Do not silently infer missing measures; label any user-authorized experiment as such.
3. Call draft_pattern. Inspect panel IDs, cut quantities, construction marks and all declared joins.
4. Call check_pattern. Resolve failures by changing measurements/options and drafting again; never manipulate the pass result.
5. Call export_pattern only after geometric checks pass. Print full scale, test the calibration mark, cut a toile and evaluate physical fit. Iterate on the measurements and options.
6. Treat illustrations as references only. Be explicit about unsupported collar/sleeve types, material behavior, stitch specifications, and unverified fit.

For human shirts use get_simon_spec and draft_simon. The FreeSewing adapter returns SVG/settings and is not independently seam-checked by this MCP; do not call the toy validator on the human SVG. Tell the user that a stand collar is supported and a camp collar is not. Preserve color/print/fabric preferences in intent. They do not replace body measurements or material behavior testing.
