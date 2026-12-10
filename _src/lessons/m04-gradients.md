lead: Counting gave us one table. To learn hundreds of thousands of numbers, a model needs to ask each one: if I nudge you, does the loss go up or down, and by how much? That's a derivative, and backpropagation gets all of them at once. You'll build it from scratch.

:::goals
- Explain a derivative as "how much the output moves when you nudge an input"
- Use the chain rule to pass derivatives through a chain of operations
- Run backpropagation by hand on a small graph, then in code
- Build a tiny autograd engine and use it to train a model with gradient descent
- Check your engine against PyTorch's autograd
:::

## The problem: a few hundred thousand knobs

Your finished GPT has about 825,000 parameters, and its loss depends on every one of them. Training means finding values that make the loss small. There's no formula for the best values, so we improve them gradually: for each parameter, work out which direction lowers the loss, and move it a little that way. Then repeat, thousands of times.

So everything comes down to one question, asked about every parameter: **if I nudge this number up slightly, what happens to the loss?** The answer is the **derivative** of the loss with respect to that parameter. All of them together are called the **gradient**.

## Derivatives: nudge and watch

Take a simple function and nudge its input:

```python
def f(x):
    return 3 * x**2 - 4 * x + 5

h = 0.001
x = 3.0
print(f(x), (f(x + h) - f(x)) / h)
```

```output
20.0 14.00300000000243
```

At $x = 3$, nudging $x$ up by a tiny $h$ moves $f$ up by about $14h$. That ratio is the derivative. Calculus gives the exact answer, $f'(x) = 6x - 4 = 14$; the small error comes from $h$ not being infinitely small.

Two things matter about a derivative:

- **The sign** tells you the direction. Positive: increasing $x$ increases $f$. To make $f$ smaller, move $x$ the other way.
- **The size** tells you how sensitive $f$ is. Big means a small nudge has a big effect.

:::note[Notation] side math
$\frac{\partial L}{\partial a}$ ("partial L by partial a") means: the derivative of L with respect to a, holding every other input fixed. In code we'll just call it `a.grad`.
:::

### Several inputs

With several inputs, ask the question about each one separately, holding the others still. For $d = a \cdot b + c$ with $a = 2$, $b = -3$, $c = 10$:

- Nudge $a$: $d$ moves by $b$ per unit, so $\frac{\partial d}{\partial a} = b = -3$.
- Nudge $b$: $\frac{\partial d}{\partial b} = a = 2$.
- Nudge $c$: $d$ moves one for one, so $\frac{\partial d}{\partial c} = 1$.

You can check the first numerically: `((2.001 * -3 + 10) - (2 * -3 + 10)) / 0.001` gives $-3$.

## The chain rule

Now chain two steps: $L$ depends on $d$, and $d$ depends on $a$. How does $L$ respond to $a$? Multiply the two sensitivities:

$$
\frac{\partial L}{\partial a} = \frac{\partial L}{\partial d} \cdot \frac{\partial d}{\partial a}
$$

If nudging $d$ moves $L$ twice as much, and nudging $a$ moves $d$ three times as much, then nudging $a$ moves $L$ six times as much. Rates multiply along a chain.

:::note[For EE graduates] side analogy
It's the gain of cascaded amplifier stages: the overall gain is the product of the stage gains. Backpropagation computes the "gain" from every parameter to the loss, through every stage of the network.
:::

## Backpropagation, by hand

Any calculation can be drawn as a **computation graph**: inputs at the left, operations in the middle, the final result at the right. Here's a small one: $L = (a \cdot b + c) \cdot f$, built in three steps:

$$
e = a \cdot b, \qquad d = e + c, \qquad L = d \cdot f
$$

Going left to right, the **forward pass** computes values. Going right to left, the **backward pass** computes each node's gradient $\frac{\partial L}{\partial \text{node}}$. You only need two local rules:

- **Addition passes the gradient through unchanged.** If $d = e + c$, then nudging $e$ or $c$ moves $d$ one for one, so both inputs receive exactly $d$'s gradient.
- **Multiplication swaps.** If $L = d \cdot f$, then $d$'s gradient is $f \times$ (gradient of $L$), and $f$'s gradient is $d \times$ (gradient of $L$). Each input gets the *other* input's value.

Start from $\frac{\partial L}{\partial L} = 1$ and walk backwards. Try it in the widget first, then read the worked version below it.

:::widget graph
:::

With $a = 2$, $b = -3$, $c = 10$, $f = -2$, the forward pass gives $e = -6$, $d = 4$, $L = -8$. Backwards:

| Node | Rule | Gradient |
|---|---|---|
| $L$ | start | 1 |
| $f$ | multiply swaps: $d \times 1$ | 4 |
| $d$ | multiply swaps: $f \times 1$ | −2 |
| $c$ | addition passes $d$'s gradient | −2 |
| $e$ | addition passes $d$'s gradient | −2 |
| $a$ | multiply swaps: $b \times$ (gradient of $e$) $= -3 \times -2$ | 6 |
| $b$ | multiply swaps: $a \times$ (gradient of $e$) $= 2 \times -2$ | −4 |

So nudging $a$ up by 0.01 raises $L$ by about 0.06, and nudging $b$ up lowers $L$. That's **backpropagation**: the chain rule, applied node by node from the output back to the inputs. It costs about the same as the forward pass, no matter how many inputs there are. That's why networks with billions of parameters can be trained at all.

## Build an autograd engine

Now automate it. Each number becomes a `Value` object that remembers its data, its gradient, which values it was made from, and how to pass gradient back to them. This is a stripped-down version of Andrej Karpathy's micrograd, and it's the same idea PyTorch implements at industrial scale.

```python
import math

class Value:
    def __init__(self, data, children=(), op=""):
        self.data = data            # the number itself
        self.grad = 0.0             # dLoss/dThis, filled in by backward()
        self._backward = lambda: None
        self._prev = set(children)  # the Values this one was computed from
        self._op = op

    def __add__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data + other.data, (self, other), "+")
        def _backward():            # addition passes the gradient through
            self.grad += out.grad
            other.grad += out.grad
        out._backward = _backward
        return out

    def __mul__(self, other):
        other = other if isinstance(other, Value) else Value(other)
        out = Value(self.data * other.data, (self, other), "*")
        def _backward():            # multiplication swaps
            self.grad += other.data * out.grad
            other.grad += self.data * out.grad
        out._backward = _backward
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, (self,), "tanh")
        def _backward():            # d/dx tanh(x) = 1 - tanh(x)^2
            self.grad += (1 - t**2) * out.grad
        out._backward = _backward
        return out

    def backward(self):
        # order every node so it comes after the nodes it was computed from
        topo, visited = [], set()
        def build(v):
            if v not in visited:
                visited.add(v)
                for child in v._prev:
                    build(child)
                topo.append(v)
        build(self)
        self.grad = 1.0             # dL/dL = 1
        for v in reversed(topo):    # walk from the output back to the inputs
            v._backward()
```

:::note[Closures] side analogy
Each `_backward` is a closure, like a Java lambda that captures `self`, `other` and `out`. Every operation leaves a small callback behind that knows its own local rule. `backward()` just calls them in the right order.
:::

`backward()` first sorts the graph so every node comes after everything it depends on (a **topological sort**), then runs the callbacks in reverse. When a node's callback runs, its own gradient is already complete, because everything that uses it came later in the forward pass.

:::note[Backend analogy] side analogy
A topological sort is how Maven or Gradle decide build order: dependencies first. Backward is that order, reversed.
:::

Run the example from above:

```python
a, b, c, f = Value(2.0), Value(-3.0), Value(10.0), Value(-2.0)
e = a * b
d = e + c
L = d * f
L.backward()
print(a.grad, b.grad, c.grad, f.grad)
```

```output
6.0 -4.0 -2.0 4.0
```

The same numbers as the table you filled in by hand.

### Why `+=` and not `=`

Look at the callbacks: they **add** to `.grad`. When a value is used in two places, its gradient is the sum of what flows back from each use. Take `y = x + x`: nudging `x` moves `y` twice as much, so the gradient must be 2. With `=`, the second use would overwrite the first, and you'd get 1. This exact bug has cost people days.

It also means gradients pile up across calls, so before each new backward pass you reset them to zero. PyTorch is the same; that's what `optimizer.zero_grad()` is for in module 5.

## Learning: gradient descent

Now you can train something. Here's a tiny dataset of 20 points generated from a hidden rule, $y = 2x_1 - 3x_2 + 1$. The model is one neuron with no activation, $\hat{y} = w_1 x_1 + w_2 x_2 + b$, starting from all zeros. The loss is the **mean squared error**: the average of $(\hat{y} - y)^2$.

Each training step does four things, and every training loop you'll ever see, including module 8's, has the same four:

1. **Forward**: compute predictions and the loss.
2. **Zero the gradients** left over from the last step.
3. **Backward**: compute the gradient of the loss with respect to every parameter.
4. **Update**: move each parameter a small step *against* its gradient: `p.data -= lr * p.grad`.

```python
params = [w1, w2, b]       # Values starting at 0.0
lr = 0.1                   # learning rate: how big each step is
for step in range(101):
    loss = Value(0.0)
    for (x1, x2), y in data:
        pred = w1 * x1 + w2 * x2 + b
        loss = loss + (pred - y) ** 2
    loss = loss * (1 / len(data))
    for p in params:
        p.grad = 0.0
    loss.backward()
    for p in params:
        p.data -= lr * p.grad
    if step % 20 == 0:
        print(f"step {step:3d}  loss {loss.data:.4f}  w1 {w1.data:+.3f}  w2 {w2.data:+.3f}  b {b.data:+.3f}")
```

```output
step   0  loss 6.4566  w1 +0.134  w2 -0.221  b +0.360
step  20  loss 0.3522  w1 +1.307  w2 -2.099  b +1.315
step  40  loss 0.0535  w1 +1.718  w2 -2.659  b +1.128
step  60  loss 0.0082  w1 +1.888  w2 -2.869  b +1.050
step  80  loss 0.0012  w1 +1.956  w2 -2.949  b +1.019
step 100  loss 0.0002  w1 +1.983  w2 -2.980  b +1.008
```

Nobody told the model the rule. It found $w_1 \approx 2$, $w_2 \approx -3$, $b \approx 1$ by following gradients downhill. (This uses `**` and `-`, which the lab adds to the `Value` class.)

:::callout[Why minus?] key
The gradient points in the direction that **increases** the loss fastest. We want the loss to go down, so we step the opposite way: subtract.
:::

### The learning rate

`lr` sets the step size. Too small and training crawls. Too large and each step overshoots the bottom of the valley, possibly by more each time, until the numbers blow up. Find both failure modes here:

:::widget descent
:::

For the loss $(w - 3)^2$, any learning rate above 1.0 diverges. Real networks have no such neat threshold, so learning rates are found by experiment. Module 8 uses $10^{-3}$.

## The same thing in PyTorch

PyTorch's autograd is your `Value` class, generalised to whole tensors and a few thousand operation types, running on GPUs:

```python
import torch
a = torch.tensor(2.0, requires_grad=True)   # "track gradients for this one"
b = torch.tensor(-3.0, requires_grad=True)
c = torch.tensor(10.0, requires_grad=True)
f = torch.tensor(-2.0, requires_grad=True)
L = (a * b + c) * f
L.backward()
print(a.grad, b.grad, c.grad, f.grad)
```

```output
tensor(6.) tensor(-4.) tensor(-2.) tensor(4.)
```

Identical. From module 5 on you'll let PyTorch do this, but you'll know exactly what `loss.backward()` is doing: building a graph during the forward pass, then walking it backwards with local rules, adding up gradients.

:::exercise[Backprop by hand: a value used twice]
For $L = x \cdot y + x$ with $x = 3$ and $y = 4$, find $\frac{\partial L}{\partial x}$ and $\frac{\partial L}{\partial y}$ by walking the graph backwards. Then check with the `Value` class.
:::hint
Let $p = x \cdot y$, so $L = p + x$. The addition passes gradient 1 to both $p$ and $x$. Then $x$ also receives gradient through $p$. Add them.
:::
:::solution
$p = 12$, $L = 15$. The addition gives $p$ a gradient of 1 and gives $x$ a gradient of 1 directly. Through the multiplication, $x$ gets $y \times 1 = 4$ and $y$ gets $x \times 1 = 3$. So $\frac{\partial L}{\partial x} = 1 + 4 = 5$ and $\frac{\partial L}{\partial y} = 3$. Check: `x, y = Value(3.0), Value(4.0); L = x * y + x; L.backward()` gives `x.grad = 5.0`, `y.grad = 3.0`.
:::
:::

:::lab[Lab 4: Backprop from scratch] lab04-micrograd 45
Build the `Value` class yourself: addition, multiplication, powers and tanh, each with its backward rule, then `backward()` with a topological sort. Every piece is checked against PyTorch. Then train the neuron above, and as a stretch goal, a two-layer network.
:::

:::quiz
? The derivative of the loss with respect to a weight is −0.5. What should gradient descent do to that weight?
- Decrease it, because the derivative is negative
+ Increase it, because increasing it lowers the loss
- Leave it alone; only positive derivatives matter
> A negative derivative means increasing the weight decreases the loss. The update `w -= lr * grad` subtracts a negative number, which increases `w`.

? In `L = d * f`, what is the gradient flowing back to `d`?
- `d` times L's gradient
+ `f` times L's gradient
- L's gradient, unchanged
> Multiplication swaps: each input's local derivative is the other input's value.

? Why does `Value.backward` add to `.grad` with `+=`?
- It's faster than assignment
+ A value used in several places must collect gradient from every use
- To keep a running average over training steps
> By the chain rule, total sensitivity is the sum over all paths. `y = x + x` must give `x.grad == 2`.

? Why do we zero the gradients before each backward pass?
+ Because backward adds to existing gradients, and last step's would pile up
- To save memory
- Because PyTorch requires it before the forward pass
> Gradients accumulate by design. Without zeroing, each step would use the sum of all past gradients.

? What happens when the learning rate is far too large?
- Training is slow but steady
+ Each step overshoots the minimum, and the loss can grow until the numbers blow up
- The gradient becomes zero
> The step size is learning rate × gradient. Too big, and you jump past the valley floor, possibly further each time.
:::

:::recap
- A derivative measures how much the output moves when you nudge an input. Its sign gives the direction; its size, the sensitivity.
- The chain rule multiplies sensitivities along a path. Backpropagation applies it node by node from the loss backwards.
- Local rules: addition passes gradients through; multiplication swaps in the other input's value. Gradients from several uses add up.
- Gradient descent repeats forward, zero gradients, backward, update. The update steps against the gradient, scaled by the learning rate.
- PyTorch's autograd does exactly what your `Value` class does, for tensors, at scale.
:::
