# Desktop VisionPsy2 retest · 23 December 2026

**Pre-event.** The [fresh offline run](pre-event-2026-12-23.json) correctly transcribed **26 of 26 fully visible fields** after normalization. Its seven decoded responses were identical to the [three earlier responses](results.json) and [four additional responses](challenge-results.json). These are seven fixed, fictional cards with two strategies. The sample gives no estimate of accuracy on new screenshots or in the OCR and WebGPU modes.

| Input | Parsed net | Replay net | Fills on card and in replay | Lens verdict |
|---|---:|---:|---:|---|
| [Flash](examples/flash.png) | −$2.00 | −$2.00 | 20 | Both figures match |
| [Harbor](examples/harbor.png) | +$8.00 | +$8.00 | 80 | Both figures match |
| [Covered](examples/covered.png) | Blank | +$2.00 | 12 | Incomplete reading |
| [Reversed](examples/reversed.png) | +$2.00 | −$2.00 | 20 | Figures differ |
| [Ticket](examples/ticket.png) | +$7.40 | +$7.40 | 37 | Both figures match |
| [Blurred](examples/blurred.png) | −$2.00 | −$2.00 | 20 | Both figures match |
| [Clipped](examples/clipped.png) | Blank | +$7.40 | 37 | Incomplete reading |

The flipped-sign example tests two separate jobs. The reader copied the visible gain correctly. [Lens](../../apps/web/src/lens/review.ts) then replayed Flash with 100 followers and found a loss. Matching numbers alone cannot establish a screenshot's authenticity.

The two unreadable amounts are scored separately. VisionPsy2 returned an explicit `null` for the covered amount and the incomplete prefix `"+$"` for the crop. The parser discarded the fragment. **Only one of the two raw answers followed the instruction to abstain.** Both amounts stayed blank during comparison. No reviewer edited a field.

A [separate WebGPU check](../../docs/VERIFICATION.md#webgpu-check-on-the-public-site) on the deployed site also read the reversed card from a fresh upload.

## Reproduce

Run from the repository root with Node dependencies installed. This first command requires Python 3.11+ and the local Node packages. It checks the PNG hashes, reparses the raw text, and recomputes the saved scores through the app's comparison function without loading a model.

```powershell
python -B tools/vision/evaluate.py --check tools/vision/pre-event-2026-12-23.json
```

For **new inference**, use the [desktop environment](README.md#start-locally) with the pinned checkpoint already on disk. Pick an unused output filename. The command refuses to overwrite a prior capture.

```powershell
.tmp/vision/Scripts/python.exe -B tools/vision/evaluate.py --save .tmp/lens-retest.json
```

If the checkpoint is cached elsewhere, pass `--model-dir` with the full path to its revision folder. The command checks the revision name and the SHA-256 of `model.safetensors` before loading. It calls [the existing reader](reader.py) on each PNG. Only after inference does [the scorer](score.mjs) load the reference answers and compare the unchanged readings with the expected visible values and replay outcomes. Misread fields, supplied unreadable amounts, wrong replay outcomes and altered inputs fail the checks. Exact raw repeats are tracked separately because formatting can differ across runtimes.

## Run conditions

The run used `qvac/VisionPsy2-850M` revision `f394118eec4441c9a3f3e282402778f550ca8241`, Python 3.13.9, Transformers 5.27.1, torch 2.13.0+cu126 and CUDA FP16 on an NVIDIA GeForce GTX 1650. The processor warned that it ignored `enable_thinking` and used reference kernels for some operations. Loading took 45.876 seconds. The seven sequential reads took 49.121 seconds in total, with a median of 5.346 seconds per image. These timings exclude the initial weight hash check and the replay step.
