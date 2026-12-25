"""Nearest points without scipy."""
import numpy as np
from mathutils.kdtree import KDTree


def nearest(P, Q):
    k = KDTree(len(Q))
    for i, q in enumerate(Q): k.insert(q, i)
    k.balance(); r = [k.find(p) for p in P]; return np.array([x[2] for x in r]), np.array([x[1] for x in r])
