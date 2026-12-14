# Dvolada QA runtime patches — exact current Worker is authoritative

Published QA runtime 0fee8c44-66e1-422e-8fe2-e5e1665b31ee. These small patches alone are not a new Worker; preserve the other active layers, guarded migrations and exact verified hashes. Avoid publishing the old repo snapshot over QA.

PIN is stored as digits metadata only, not as a code. New checkout from compatible QA asset sends pin_mode=4, records 4 digits and limits to 3 attempts; pre-existing/old assets keep 6 digits and 5 attempts. Do not roll back to a verifier that supports only six if four-digit orders exist; disable generation in a forward version while retaining dual validation. Source here is differential exact minified anchors and transport wrapper, not the APK.

The versioned asset directory keeps each role's initial ESM and all relative lazy imports on the same React module. It routes only public JS/CSS/assets and preserves the inner composed PIN4, budget and earnings transformations. Keep this graph or rebuild a single coherent static bundle before changing app asset hashes.

Other layers: iPhone 1f4e227; broadcast 4f68f1e; PIN viewport e3c61a8; ratings 918adde; polling budget 52dee10; spots 39ccd9f; courier settings 73cd185; courier earnings exact runtime pair 4dc47fb. Audio Android 1.0.7 is a separate signed artifact.
