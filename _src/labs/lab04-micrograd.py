# %% [markdown]
# # Lab 4: Backprop from scratch
#
# Companion to **Module 4: How models learn** of *Build your own GPT*.
#
# You'll build a tiny autograd engine, one method at a time, checking each piece against PyTorch. Then you'll use it to train a model with gradient descent.
#
# The `Value` class skeleton is in the setup cell. Each exercise asks you to write one method as a plain function, which the cell then attaches to the class (`Value.__add__ = add`). That way you can redo one method without retyping the whole class.

# %% [hidden]
#@title ▶ Run this first: the Value skeleton and the checks
import math, random, torch

class Value:
    def __init__(self, data, children=(), op=""):
        self.data = data
        self.grad = 0.0
        self._backward = lambda: None
        self._prev = set(children)
        self._op = op
    def __repr__(self):
        return f"Value(data={self.data:.4f}, grad={self.grad:.4f})"
    # conveniences built on the methods you'll write
    def __neg__(self): return self * -1
    def __sub__(self, other): return self + (-other)
    def __radd__(self, other): return self + other
    def __rmul__(self, other): return self * other

def check(cond, good="Correct!", bad="Not yet."):
    print(("✅ " + good) if cond else ("❌ " + bad))
    return bool(cond)

def close(a, b, tol=1e-6):
    try:
        return abs(float(a) - float(b)) < tol
    except Exception:
        return False
print("Setup done.")

# %% [markdown]
# ## Exercise 1: addition
# Write `add(self, other)`. It must:
# 1. wrap `other` in a `Value` if it's a plain number,
# 2. create `out = Value(self.data + other.data, (self, other), "+")`,
# 3. define a `_backward()` closure that passes `out.grad` through to **both** inputs (use `+=`),
# 4. attach it as `out._backward` and return `out`.

# %% [exercise]
def add(self, other):
    other = other if isinstance(other, Value) else Value(other)
    out = None  # your code
    return out

Value.__add__ = add

# %%
a, b = Value(2.0), Value(-3.0)
c = a + b
if c is not None:
    c.grad = 1.0
    c._backward()
check(c is not None and close(c.data, -1.0) and close(a.grad, 1.0) and close(b.grad, 1.0),
      "Addition passes the gradient straight through.", "c should be -1.0, and after c._backward() both a.grad and b.grad should be 1.0")

# %% [solution]
#@title Solution
def add(self, other):
    other = other if isinstance(other, Value) else Value(other)
    out = Value(self.data + other.data, (self, other), "+")
    def _backward():
        self.grad += out.grad
        other.grad += out.grad
    out._backward = _backward
    return out

Value.__add__ = add

# %% [markdown]
# ## Exercise 2: multiplication
# Same pattern. The backward rule swaps: `self` gets `other.data * out.grad`, and `other` gets `self.data * out.grad`.

# %% [exercise]
def mul(self, other):
    other = other if isinstance(other, Value) else Value(other)
    out = None  # your code
    return out

Value.__mul__ = mul

# %%
a, b = Value(2.0), Value(-3.0)
c = a * b
if c is not None:
    c.grad = 1.0
    c._backward()
check(c is not None and close(c.data, -6.0) and close(a.grad, -3.0) and close(b.grad, 2.0),
      "Multiplication swaps the values.", "c should be -6.0; a.grad should be b.data (-3) and b.grad should be a.data (2)")

# %% [solution]
#@title Solution
def mul(self, other):
    other = other if isinstance(other, Value) else Value(other)
    out = Value(self.data * other.data, (self, other), "*")
    def _backward():
        self.grad += other.data * out.grad
        other.grad += self.data * out.grad
    out._backward = _backward
    return out

Value.__mul__ = mul

# %% [markdown]
# ## Exercise 3: `backward()` for a whole graph
# Write `backward(self)`:
# 1. build `topo`, a list where every node appears **after** all the nodes it was computed from (depth-first: visit children first, then append the node),
# 2. set `self.grad = 1.0`,
# 3. call `_backward()` on every node in **reverse** order.

# %% [exercise]
def backward(self):
    topo, visited = [], set()
    # your code
    pass

Value.backward = backward

# %%
a, b, c, f = Value(2.0), Value(-3.0), Value(10.0), Value(-2.0)
L = (a * b + c) * f
L.backward()
print("grads:", a.grad, b.grad, c.grad, f.grad)
check(all(close(x, y) for x, y in [(a.grad, 6), (b.grad, -4), (c.grad, -2), (f.grad, 4)]),
      "Same as the table in the lesson: 6, -4, -2, 4", "Expected 6.0 -4.0 -2.0 4.0. Did you seed L.grad = 1.0 and walk the nodes in reverse topological order?")

# %% [solution]
#@title Solution
def backward(self):
    topo, visited = [], set()
    def build(v):
        if v not in visited:
            visited.add(v)
            for child in v._prev:
                build(child)
            topo.append(v)
    build(self)
    self.grad = 1.0
    for v in reversed(topo):
        v._backward()

Value.backward = backward

# %% [markdown]
# ## Exercise 4: powers and tanh
# - `pow_(self, k)` for a plain number `k`: value `self.data ** k`; local derivative `k * self.data ** (k - 1)`.
# - `tanh(self)`: value `math.tanh(self.data)`; local derivative `1 - tanh(x)**2`.
#
# The check compares your gradients with PyTorch's on random inputs.

# %% [exercise]
def pow_(self, k):
    out = None  # your code
    return out

def tanh(self):
    out = None  # your code
    return out

Value.__pow__ = pow_
Value.tanh = tanh

# %%
ok = True
for _ in range(5):
    x0 = random.uniform(-2, 2)
    x = Value(x0)
    y = (x ** 3 + x.tanh() * 2) ** 2 if x.tanh() is not None and (x ** 3) is not None else None
    if y is None:
        ok = False; break
    y.backward()
    xt = torch.tensor(x0, dtype=torch.float64, requires_grad=True)
    yt = (xt ** 3 + torch.tanh(xt) * 2) ** 2
    yt.backward()
    ok &= close(y.data, yt.item(), 1e-6) and close(x.grad, xt.grad.item(), 1e-6)
check(ok, "Your pow and tanh match PyTorch, value and gradient.", "Compare your local derivatives with k * x**(k-1) and 1 - tanh(x)**2")

# %% [solution]
#@title Solution
def pow_(self, k):
    out = Value(self.data ** k, (self,), f"**{k}")
    def _backward():
        self.grad += k * self.data ** (k - 1) * out.grad
    out._backward = _backward
    return out

def tanh(self):
    t = math.tanh(self.data)
    out = Value(t, (self,), "tanh")
    def _backward():
        self.grad += (1 - t ** 2) * out.grad
    out._backward = _backward
    return out

Value.__pow__ = pow_
Value.tanh = tanh

# %% [markdown]
# ## Exercise 5: a value used twice
# Run this cell. Then, as an experiment, change `+=` to `=` in your `add` (exercise 1), re-run both cells, and see what breaks. Change it back afterwards!

# %%
x = Value(3.0)
y = x + x
y.backward()
check(close(x.grad, 2.0), "x.grad is 2: both uses of x contribute", "x.grad should be 2. Is add using += ?")
x, w = Value(3.0), Value(4.0)
L = x * w + x
L.backward()
check(close(x.grad, 5.0) and close(w.grad, 3.0), "the exercise from the lesson: dL/dx = 5, dL/dw = 3", "Expected x.grad 5 and w.grad 3")

# %% [markdown]
# ## Exercise 6: train with gradient descent
# The data comes from a hidden rule: `y = 2*x1 - 3*x2 + 1`. Train `w1, w2, b` (all starting at 0) to find it.
#
# Inside the loop, write the four steps: forward (mean squared error over all 20 points), zero the gradients, backward, update with `p.data -= lr * p.grad`.

# %%
random.seed(42)
data = []
for _ in range(20):
    u, v = random.uniform(-1, 1), random.uniform(-1, 1)
    data.append(((u, v), 2 * u - 3 * v + 1))

# %% [exercise]
w1, w2, b = Value(0.0), Value(0.0), Value(0.0)
params = [w1, w2, b]
lr = 0.1
for step in range(101):
    loss = Value(0.0)
    # 1. forward: add up (pred - y) ** 2 over the data, then divide by len(data)
    # 2. zero the gradients
    # 3. backward
    # 4. update
    if step % 20 == 0:
        print(f"step {step:3d}  loss {loss.data:.4f}  w1 {w1.data:+.3f}  w2 {w2.data:+.3f}  b {b.data:+.3f}")

# %%
check(loss.data < 1e-3 and close(w1.data, 2, 0.05) and close(w2.data, -3, 0.05) and close(b.data, 1, 0.05),
      "The model discovered the rule from data alone.", "Loss should end below 0.001 with w1≈2, w2≈-3, b≈1. Check the minus sign in the update.")

# %% [solution]
#@title Solution
w1, w2, b = Value(0.0), Value(0.0), Value(0.0)
params = [w1, w2, b]
lr = 0.1
for step in range(101):
    loss = Value(0.0)
    for (u, v), y in data:
        pred = w1 * u + w2 * v + b
        loss = loss + (pred - y) ** 2
    loss = loss * (1 / len(data))
    for p in params:
        p.grad = 0.0
    loss.backward()
    for p in params:
        p.data -= lr * p.grad
    if step % 20 == 0:
        print(f"step {step:3d}  loss {loss.data:.4f}  w1 {w1.data:+.3f}  w2 {w2.data:+.3f}  b {b.data:+.3f}")

# %% [markdown]
# ## Stretch goal: a small neural network
# Real networks stack neurons in layers with a non-linear activation (here `tanh`). This 3 → 4 → 4 → 1 network learns to output the targets `ys` for four inputs. It uses nothing but your `Value` class. Try changing the learning rate or the number of steps.

# %%
class Neuron:
    def __init__(self, nin):
        self.w = [Value(random.uniform(-1, 1)) for _ in range(nin)]
        self.b = Value(0.0)
    def __call__(self, x):
        act = self.b
        for wi, xi in zip(self.w, x):
            act = act + wi * xi
        return act.tanh()
    def parameters(self):
        return self.w + [self.b]

class Layer:
    def __init__(self, nin, nout):
        self.neurons = [Neuron(nin) for _ in range(nout)]
    def __call__(self, x):
        outs = [n(x) for n in self.neurons]
        return outs[0] if len(outs) == 1 else outs
    def parameters(self):
        return [p for n in self.neurons for p in n.parameters()]

class MLP:
    def __init__(self, nin, nouts):
        sizes = [nin] + nouts
        self.layers = [Layer(sizes[i], sizes[i + 1]) for i in range(len(nouts))]
    def __call__(self, x):
        for layer in self.layers:
            x = layer(x)
        return x
    def parameters(self):
        return [p for l in self.layers for p in l.parameters()]

random.seed(1337)
net = MLP(3, [4, 4, 1])
xs = [[2.0, 3.0, -1.0], [3.0, -1.0, 0.5], [0.5, 1.0, 1.0], [1.0, 1.0, -1.0]]
ys = [1.0, -1.0, -1.0, 1.0]
print("parameters:", len(net.parameters()))
for step in range(200):
    preds = [net(x) for x in xs]
    loss = sum(((p - y) ** 2 for p, y in zip(preds, ys)), Value(0.0))
    for p in net.parameters():
        p.grad = 0.0
    loss.backward()
    for p in net.parameters():
        p.data -= 0.05 * p.grad
    if step % 40 == 0 or step == 199:
        print(f"step {step:3d}  loss {loss.data:.4f}  preds {[round(p.data, 2) for p in preds]}")

# %% [markdown]
# ## Done
# You built backpropagation. From here on PyTorch does it for you on whole tensors, but you know what `loss.backward()` means. Back to the lesson for the quiz.
