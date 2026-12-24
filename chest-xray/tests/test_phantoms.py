import numpy as np

from chest_xray.phantoms import SPLITS, draw_chest, phantom


def test_same_number_same_drawing():
    first, second = phantom("train", 12), phantom("train", 12)
    assert first[1] == second[1]
    assert np.array_equal(first[0], second[0])


def test_no_drawing_is_shared_between_splits():
    drawings = [phantom(split, index)[0].tobytes() for split in SPLITS for index in range(12)]
    assert len(set(drawings)) == len(drawings)


def test_classes_are_balanced():
    assert sum(phantom("test", index)[1] for index in range(40)) == 20


def test_patches_make_the_lungs_uneven_and_not_just_brighter():
    def difference_between_sides(patches):
        spreads = []
        for seed in range(12):
            picture = np.asarray(draw_chest(patches, np.random.default_rng(seed)), float)
            left, right = picture[120:220, 50:120], np.fliplr(picture[120:220, 200:270])
            spreads.append(np.abs(left - right).mean() / picture.std())
        return np.mean(spreads)

    assert difference_between_sides(True) > difference_between_sides(False)
