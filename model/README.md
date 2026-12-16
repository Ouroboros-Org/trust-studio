# Ear surface

The quantized [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) ONNX graph exposes two intermediate patch outputs. Its weights are unchanged. The descriptors in 280.bin come from the generated sample ear and the ordered points in src/engine/guide.json. The build verifies both artifacts and packages the matching ONNX Runtime from the lockfile. See [notices](../public/notices.txt).

The worker estimates relative depth from monocular views. It registers accepted views to the final image and blends their depth, with reduced weight for disagreement. The visible triangle surface controls shading and hoop occlusion. The wearer’s actual dimensions, hidden anatomy and suitability for a piercing require in-person assessment.
