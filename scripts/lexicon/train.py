"""Trains packages/core/lexicon.bin, the word vectors behind the light search.

  python scripts/lexicon/train.py <folder> packages/core/lexicon.bin

<folder> holds lexicon-data.json from scripts/lexicon/data.ts. Needs torch,
transformers and tokenizers. Runs on a CPU in about ten minutes.

One 128-number vector per word piece starts from BAAI/bge-small-en-v1.5 (MIT)
and is tuned so that a request lands near the skill that answers it. At search
time a text is only the weighted sum of its vectors: no model runs.
"""

import json
import math
import random
import struct
import sys
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from tokenizers import Tokenizer
from transformers import AutoModel, AutoTokenizer

folder, target = sys.argv[1:3]
DIM, EPOCHS, BATCH, PROMPTS = 128, 3, 512, 0.7
torch.manual_seed(0)
random.seed(0)

data = json.load(open(folder + "/lexicon-data.json", encoding="utf8"))
name = "BAAI/bge-small-en-v1.5"
vocabulary = AutoTokenizer.from_pretrained(name).get_vocab()
pieces = Tokenizer.from_file("catalog/build/models/Xenova/bge-small-en-v1.5/tokenizer.json")
pieces.no_truncation()
pieces.no_padding()

# Latin text only. Other scripts would double the file for a vocabulary this
# model never learned to use.
words = sorted(vocabulary, key=vocabulary.get)
kept = [w for w in words if not w.startswith("[") or len(w) == 1]
kept = [w for w in kept if all(ord(c) < 0x250 or 0x2010 <= ord(c) <= 0x2122 for c in w)]
row = np.full(len(words), -1)
for i, w in enumerate(kept):
    row[vocabulary[w]] = i
print(len(kept), "word pieces of", len(words))


def encode(texts, cap):
    out = []
    # A cut can leave half an emoji, which is not valid text.
    texts = [t.encode("utf8", "ignore").decode("utf8") for t in texts]
    for e in pieces.encode_batch(texts, add_special_tokens=False):
        ids = [int(row[i]) for i in e.ids if row[i] >= 0]
        out.append(ids[:cap])
    return out


def start():
    model = AutoModel.from_pretrained(name).eval()
    ids = torch.tensor([vocabulary[w] for w in kept])
    out = []
    with torch.no_grad():
        for part in ids.split(1024):
            x = torch.stack([torch.full_like(part, 101), part, torch.full_like(part, 102)], 1)
            out.append(model(input_ids=x, attention_mask=torch.ones_like(x)).last_hidden_state.mean(1))
    e = torch.cat(out).numpy()
    e = e - e.mean(0)
    _, _, vt = np.linalg.svd(e, full_matrices=False)
    e = (e @ vt[:DIM].T).astype(np.float32)
    return e / (np.linalg.norm(e, axis=1, keepdims=True) + 1e-6)


catalog = data["catalog"]
heads = encode([s["head"] for s in catalog], 160)
bodies = encode([s["body"][:2500] for s in catalog], 400)
prompts = [encode(s["train"], 200) for s in catalog]
train = data["train"]
theads = encode([s["head"] for s in train["skills"]], 160)
tbodies = encode([s["body"] for s in train["skills"]], 400)
queries = encode([q["text"] for q in train["queries"]], 200)
answers = [q["skills"] for q in train["queries"]]

count = np.ones(len(kept))
documents = theads + tbodies + queries[:20000]
for ids in documents:
    for i in set(ids):
        count[i] += 1
rarity = np.log(len(documents) / count) / 6


def bags(lists):
    offsets = np.cumsum([0] + [len(x) for x in lists[:-1]])
    return torch.tensor([t for x in lists for t in x] or [0]), torch.tensor(offsets)


class Lexicon(nn.Module):
    def __init__(self):
        super().__init__()
        self.vectors = nn.EmbeddingBag(len(kept), DIM, mode="sum", _weight=torch.tensor(start()))
        self.weight = nn.Embedding(len(kept), 1, _weight=torch.tensor(rarity, dtype=torch.float32)[:, None])
        self.body = nn.Parameter(torch.tensor(0.4))

    def forward(self, lists):
        ids, offsets = bags(lists)
        return F.normalize(self.vectors(ids, offsets, per_sample_weights=F.softplus(self.weight(ids)[:, 0] * 2)), dim=1)

    def skill(self, head, body):
        has = torch.tensor([1.0 if x else 0.0 for x in body])[:, None]
        return F.normalize(self(head) + self.body * self(body) * has, dim=1)


def with_prompts(vectors, samples, share):
    return F.normalize(vectors + share * F.normalize(samples.mean(1), dim=1), dim=1)


def catalog_vectors(model):
    samples = model([p for group in prompts for p in group]).view(len(catalog), 7, -1)
    return with_prompts(model.skill(heads, bodies), samples, PROMPTS)


def check(model):
    test = data["test"]
    with torch.no_grad():
        vectors = catalog_vectors(model)
        gold = torch.arange(len(catalog))
        for slot in ("slot0", "slot2"):
            s = model(encode([c[slot] for c in catalog], 200)) @ vectors.T
            rank = (s > s[gold, gold][:, None]).sum(1)
            print(slot, "first %.1f top three %.1f" % (100 * (rank < 1).float().mean(), 100 * (rank < 3).float().mean()))
        docs = model.skill(encode([s["head"] for s in test["skills"]], 160), encode([s["body"] for s in test["skills"]], 400))
        top = (model(encode([q["text"] for q in test["queries"]], 200)) @ docs.T).topk(3, 1).indices.tolist()
        hits = [any(t in q["skills"] for t in ids) for ids, q in zip(top, test["queries"])]
        print("SkillRet test, top three %.1f" % (100 * sum(hits) / len(hits)), flush=True)


model = Lexicon()
steps = EPOCHS * (len(queries) // BATCH)
optimizer = torch.optim.AdamW(
    [
        {"params": [model.vectors.weight], "lr": 3e-3},
        {"params": [model.weight.weight, model.body], "lr": 1e-2},
    ],
    weight_decay=0,
)
schedule = torch.optim.lr_scheduler.LambdaLR(optimizer, lambda i: min(1, i / 50) * max(0.02, 1 - i / steps))
order = list(range(len(queries)))
begun = time.time()
for epoch in range(EPOCHS):
    random.shuffle(order)
    for at in range(0, len(order) - BATCH + 1, BATCH):
        batch = order[at : at + BATCH]
        positive = [random.choice(answers[i]) for i in batch]
        # People also type a few keywords, so shorten a third of the requests.
        asked = [
            random.sample(queries[i], max(4, int(len(queries[i]) * random.uniform(0.15, 0.5))))
            if len(queries[i]) > 12 and random.random() < 0.35
            else queries[i]
            for i in batch
        ]
        pool = sorted(set(positive))
        pool += [i for i in random.sample(range(len(theads)), 512) if i not in set(pool)]
        place = {p: n for n, p in enumerate(pool)}
        docs = model.skill([theads[p] for p in pool], [tbodies[p] if random.random() < 0.7 else [] for p in pool])
        scores = model(asked) @ docs.T * 20
        # Another right answer to the same request is not a wrong one.
        also = torch.zeros_like(scores, dtype=torch.bool)
        for r, i in enumerate(batch):
            for p in answers[i]:
                if p in place and p != positive[r]:
                    also[r, place[p]] = True
        loss = F.cross_entropy(scores.masked_fill(also, -1e4), torch.tensor([place[p] for p in positive]))
        # One catalog prompt against its guide and the guide's other prompts.
        some = random.sample(range(len(catalog)), 384)
        left = [random.randrange(7) for _ in some]
        rest = model([p for c, k in zip(some, left) for n, p in enumerate(prompts[c]) if n != k])
        docs = with_prompts(
            model.skill([heads[c] for c in some], [bodies[c] for c in some]),
            rest.view(len(some), 6, -1),
            random.choice([0, PROMPTS, 1.5]),
        )
        asked = model([prompts[c][k] for c, k in zip(some, left)])
        loss = loss + 0.7 * F.cross_entropy(asked @ docs.T * 20, torch.arange(len(some)))
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        schedule.step()
    print("epoch", epoch + 1, "seconds", round(time.time() - begun), "loss %.2f" % loss.item())
    check(model)

# Four bits a number with one scale per word piece.
with torch.no_grad():
    table = (model.vectors.weight * F.softplus(model.weight.weight * 2)).numpy()
    scale = np.abs(table).max(1) / 7
    small = np.clip(np.round(table / scale[:, None]), -7, 7).astype(np.int8)
    model.vectors.weight.copy_(torch.tensor(small * scale[:, None], dtype=torch.float32))
    model.weight.weight.fill_(math.log(math.e - 1) / 2)
    print("after rounding to four bits")
    check(model)
    vectors = catalog_vectors(model).numpy()

# Tells requests a skill could answer from everyday questions.
unrelated = encode(data["unrelated"], 200)
random.shuffle(unrelated)
held, unrelated = unrelated[:1500], unrelated[1500:]
# People also type a few words, so both kinds get shortened copies.
unrelated += [q[: random.randint(4, 9)] for q in unrelated]
related = [p for group in prompts for p in group] + random.sample(queries, 12000)
related += [random.sample(q, max(4, len(q) // 4)) for q in random.sample(queries, 4000) if len(q) > 16]
related += [q[: random.randint(4, 9)] for group in prompts for q in group[:3]]
with torch.no_grad():
    x = torch.cat([model(related), model(unrelated)])
    y = torch.cat([torch.ones(len(related)), torch.zeros(len(unrelated))])
scope = nn.Linear(DIM, 1)
balance = torch.where(y > 0, 0.5 / len(related), 0.5 / len(unrelated)) * len(y)
solver = torch.optim.LBFGS(scope.parameters(), max_iter=300, line_search_fn="strong_wolfe")


def step():
    solver.zero_grad()
    loss = (F.binary_cross_entropy_with_logits(scope(x)[:, 0], y, weight=balance)) + 2e-4 * scope.weight.square().sum() / 2
    loss.backward()
    return loss


solver.step(step)
with torch.no_grad():
    print("held-out everyday questions let through %.3f" % (scope(model(held)) > 0).float().mean())
    slot = scope(model(encode([c["slot2"] for c in catalog], 200)))
    print("slot2 requests let through %.3f" % (slot > 0).float().mean())

ids = open(folder + "/lexicon-keys.txt").read().split()
assert len(ids) == len(catalog)
listing = "\n".join(kept).encode("utf8")
with open(target, "wb") as f:
    f.write(b"SKPLEX01")
    f.write(struct.pack("<5I", DIM, len(kept), len(catalog), len(listing), 0))
    f.write(struct.pack("<f", model.body.item()))
    f.write(np.append(scope.weight.detach().numpy()[0], scope.bias.item()).astype("<f4").tobytes())
    f.write(listing)
    f.write(b"\0" * (-f.tell() % 4))
    f.write(scale.astype("<f4").tobytes())
    packed = (small + 8).astype(np.uint8)
    f.write((packed[:, ::2] | packed[:, 1::2] << 4).tobytes())
    for key, vector in zip(ids, vectors):
        f.write(bytes.fromhex(key))
        f.write(np.round(vector * 127 / np.abs(vector).max()).astype(np.int8).tobytes())
    print("bytes", f.tell())
