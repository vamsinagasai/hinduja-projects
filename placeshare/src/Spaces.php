<?php

declare(strict_types=1);

namespace PlaceShare;

use PDO;

final class Spaces
{
    public function __construct(private readonly PDO $db)
    {
    }

    /** Every space with its desks. */
    public function all(): array
    {
        $desks = [];
        foreach ($this->db->query('SELECT id, space_id, label, perk, x, y FROM desks ORDER BY label') as $desk) {
            $spaceId = $desk['space_id'];
            unset($desk['space_id']);
            $desks[$spaceId][] = $desk;
        }

        $spaces = [];
        foreach ($this->db->query('SELECT id, slug, name, about, opens, closes FROM spaces ORDER BY id') as $space) {
            $id = $space['id'];
            unset($space['id']);
            $spaces[] = $space + ['desks' => $desks[$id] ?? []];
        }
        return $spaces;
    }

    /**
     * The hours that are held in one space on one day. It says which ones belong
     * to the viewer, and never who holds the others.
     *
     * @return list<array{desk_id: int, hour: int, yours: bool}>
     */
    public function heldHours(string $slug, string $day, ?int $viewerId): array
    {
        $space = $this->db->prepare('SELECT id FROM spaces WHERE slug = ?');
        $space->execute([$slug]);
        $spaceId = $space->fetchColumn();
        if ($spaceId === false) {
            throw ApiError::notFound('We do not know that space.');
        }

        $held = $this->db->prepare(
            'SELECT h.desk_id, h.hour, h.user_id
               FROM booking_hours h JOIN desks d ON d.id = h.desk_id
              WHERE d.space_id = ? AND h.day = ?
              ORDER BY h.desk_id, h.hour'
        );
        $held->execute([$spaceId, $day]);
        return array_map(static fn (array $row): array => [
            'desk_id' => $row['desk_id'],
            'hour' => $row['hour'],
            'yours' => $row['user_id'] === $viewerId,
        ], $held->fetchAll());
    }
}
