import numpy as np
import pytest

from knee_xray.phantoms import GRADES, SPLITS, draw_knee, phantom


def test_same_number_same_drawing():
    first, second = phantom("train", 12), phantom("train", 12)
    assert first[1] == second[1]
    assert np.array_equal(first[0], second[0])


def test_no_drawing_is_shared_between_splits():
    drawings = [phantom(split, index)[0].tobytes() for split in SPLITS for index in range(15)]
    assert len(set(drawings)) == len(drawings)


def test_grades_are_balanced():
    counts = np.bincount([phantom("test", index)[1] for index in range(50)])
    assert counts.tolist() == [10] * GRADES


@pytest.mark.parametrize("seed", range(4))
def test_a_worn_knee_has_a_smaller_dark_gap(seed):
    def dark_gap(grade):
        """Dark pixels between the bones, down a line through the middle of one side of the joint."""
        rng = np.random.default_rng(seed)
        columns = np.asarray(draw_knee(grade, rng), float)[110:220, 110:210]
        return (columns < columns.mean() * 0.72).sum()

    assert dark_gap(4) < dark_gap(0)
