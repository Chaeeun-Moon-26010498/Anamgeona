"""Local multilingual sentence embeddings. No API keys or external text transmission."""
import hashlib
import os
from pathlib import Path
import tempfile
from urllib.request import urlopen
from functools import lru_cache

REVISION = "2c4055b12046f11709e9df2c122e59ffbdc2f900"
FILES = {
    "model_quantized.onnx": ("onnx/model_quantized.onnx", "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc"),
    "tokenizer.json": ("tokenizer.json", "b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441"),
}

def model_files():
    folder = Path(os.environ.get("LUNCHFIT_MODEL_DIR", Path.home() / ".cache" / "lunchfit" / REVISION))
    folder.mkdir(parents=True, exist_ok=True)
    for name, (relative, checksum) in FILES.items():
        dest = folder / name
        if dest.exists():
            with dest.open("rb") as handle:
                if hashlib.file_digest(handle, "sha256").hexdigest() == checksum:
                    continue
        url = f"https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/{REVISION}/{relative}"
        print(f"Downloading {name} ...", flush=True)
        temp = None
        try:
            with tempfile.NamedTemporaryFile(dir=folder, delete=False) as handle:
                temp = Path(handle.name)
                digest = hashlib.sha256()
                with urlopen(url, timeout=80) as stream:
                    while block := stream.read(1024*1024):
                        digest.update(block)
                        handle.write(block)
            if digest.hexdigest() != checksum:
                raise ValueError("모델 파일 검증 실패")
            os.replace(temp, dest)
        finally:
            if temp is not None: temp.unlink(missing_ok=True)
    return folder

@lru_cache(maxsize=1)
def load():
    from tokenizers import Tokenizer
    import onnxruntime as ort
    folder = model_files()
    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
    tokenizer.enable_truncation(max_length=128)
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 2
    session = ort.InferenceSession(str(folder / "model_quantized.onnx"), opts, providers=["CPUExecutionProvider"])
    return tokenizer, session

def encode(text):
    import numpy as np
    tokenizer, session = load()
    encoded = tokenizer.encode(text)
    batch = {key: np.asarray([value], dtype=np.int64) for key, value in
             (("input_ids",encoded.ids), ("attention_mask",encoded.attention_mask), ("token_type_ids",encoded.type_ids))}
    hidden = session.run(None, batch)[0][0]
    vector = hidden[np.asarray(encoded.attention_mask, dtype=bool)].mean(axis=0)
    vector /= max(np.linalg.norm(vector), 1e-12)
    return np.round(vector, 6).tolist()
