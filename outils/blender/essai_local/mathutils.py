# Un petit « mathutils » de remplacement (sans Blender), juste assez pour vérifier les poses des chats en local.
import math
import numpy as np


class Vector:
    __slots__ = ("v",)

    def __init__(self, v=(0.0, 0.0, 0.0)):
        self.v = np.array([float(x) for x in v])

    x = property(lambda s: s.v[0], lambda s, a: s.v.__setitem__(0, a))
    y = property(lambda s: s.v[1], lambda s, a: s.v.__setitem__(1, a))
    z = property(lambda s: s.v[2], lambda s, a: s.v.__setitem__(2, a))

    def __iter__(self):
        return iter(self.v.tolist())

    def __len__(self):
        return len(self.v)

    def __getitem__(self, i):
        return self.v[i]

    def __add__(self, o):
        return Vector(self.v + Vector._v(o))

    __radd__ = __add__

    def __sub__(self, o):
        return Vector(self.v - Vector._v(o))

    def __rsub__(self, o):
        return Vector(Vector._v(o) - self.v)

    def __mul__(self, k):
        if isinstance(k, Vector):
            return Vector(self.v * k.v)
        return Vector(self.v * k)

    __rmul__ = __mul__

    def __truediv__(self, k):
        return Vector(self.v / k)

    def __neg__(self):
        return Vector(-self.v)

    def __matmul__(self, o):
        return float(self.v @ Vector._v(o))

    @staticmethod
    def _v(o):
        return o.v if isinstance(o, Vector) else np.array([float(x) for x in o])

    def dot(self, o):
        return float(self.v @ Vector._v(o))

    def cross(self, o):
        return Vector(np.cross(self.v, Vector._v(o)))

    @property
    def length(self):
        return float(np.linalg.norm(self.v))

    @property
    def length_squared(self):
        return float(self.v @ self.v)

    def normalized(self):
        n = np.linalg.norm(self.v)
        return Vector(self.v / n if n > 1e-12 else self.v)

    def normalize(self):
        n = np.linalg.norm(self.v)
        if n > 1e-12:
            self.v = self.v / n

    def copy(self):
        return Vector(self.v.copy())

    def lerp(self, o, t):
        return Vector(self.v + (Vector._v(o) - self.v) * t)

    def angle(self, o):
        a = self.normalized().v
        b = Vector(o).normalized().v
        return float(math.acos(max(-1.0, min(1.0, a @ b))))

    def orthogonal(self):
        a = np.array([1.0, 0, 0]) if abs(self.v[0]) < 0.9 else np.array([0, 1.0, 0])
        return Vector(np.cross(self.v, a))

    def to_4d(self):
        return Vector(list(self.v[:3]) + [1.0])

    def to_3d(self):
        return Vector(self.v[:3])

    def __repr__(self):
        return "Vector(%s)" % ", ".join("%.3f" % x for x in self.v)


class Matrix:
    def __init__(self, rows=None):
        self.m = np.array(rows, dtype=float) if rows is not None else np.eye(4)

    @staticmethod
    def Identity(n):
        return Matrix(np.eye(n))

    @staticmethod
    def Rotation(angle, size, axis):
        c, s = math.cos(angle), math.sin(angle)
        if isinstance(axis, str):
            if axis == "X":
                r = [[1, 0, 0], [0, c, -s], [0, s, c]]
            elif axis == "Y":
                r = [[c, 0, s], [0, 1, 0], [-s, 0, c]]
            else:
                r = [[c, -s, 0], [s, c, 0], [0, 0, 1]]
            r = np.array(r, dtype=float)
        else:
            k = Vector(axis).normalized().v
            K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
            r = np.eye(3) + s * K + (1 - c) * (K @ K)
        if size == 4:
            m = np.eye(4)
            m[:3, :3] = r
            return Matrix(m)
        return Matrix(r)

    @staticmethod
    def Translation(t):
        m = np.eye(4)
        m[:3, 3] = list(t)[:3]
        return Matrix(m)

    @staticmethod
    def Scale(k, size):
        m = np.eye(size) * k
        if size == 4:
            m[3, 3] = 1
        return Matrix(m)

    def __matmul__(self, o):
        if isinstance(o, Matrix):
            return Matrix(self.m @ o.m)
        v = Vector._v(o)
        if self.m.shape[0] == 4 and len(v) == 3:
            return Vector((self.m @ np.append(v, 1.0))[:3])
        return Vector(self.m @ v)

    def inverted(self):
        return Matrix(np.linalg.inv(self.m))

    def copy(self):
        return Matrix(self.m.copy())

    def __getitem__(self, i):
        return self.m[i].tolist()

    def __iter__(self):
        return iter([list(r) for r in self.m])

    def to_3x3(self):
        return Matrix(self.m[:3, :3])

    def to_4x4(self):
        m = np.eye(4)
        k = min(4, self.m.shape[0])
        m[:k, :k] = self.m[:k, :k]
        return Matrix(m)
