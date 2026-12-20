# Architecture and validation boundary

The design intent is descriptive; a pattern model must retain the computational values. Store dimensions in mm; preserve input and output provenance. A garment engine adapter must declare its supported measurements, style options, model format and available checks. Do not equate render success with a correct sewing pattern.

Current toy validator checks straight-edge ring crossings, degenerate edges, nonzero ring area and declared seam length difference <= 0.5 mm. It does not check all possible collinear overlaps, material performance, ergonomics or stitchability. Grain lines are construction marks, not a nesting implementation. FreeSewing has a separate native SVG representation; converting it into a shared editable stitch graph is future work.

For printed deliverables verify scale physically. Measure fabric stretch, shrink and nap before choosing ease or cutting. Obtain the actual garment maker's feedback and version all pattern revisions.
