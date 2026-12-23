-- Optional reference seed data for local relational database testing.
-- Active app runtime currently uses browser localStorage rather than SQL.

INSERT INTO users (id, full_name, email, role)
VALUES
    ('11111111-1111-4111-8111-111111111111', 'Green Leaf Kitchen', 'kitchen@example.com', 'restaurant'),
    ('22222222-2222-4222-8222-222222222222', 'Community Care NGO', 'care@example.com', 'ngo'),
    ('33333333-3333-4333-8333-333333333333', 'Aarav Patel', 'volunteer@example.com', 'volunteer')
ON CONFLICT (email) DO NOTHING;

INSERT INTO food_listings (
    id,
    donor_user_id,
    name,
    category,
    description,
    quantity,
    available_until,
    pickup_location,
    storage_conditions,
    status
)
VALUES
    (
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        '11111111-1111-4111-8111-111111111111',
        'Cooked Rice, Dal & Vegetable Curry',
        'Cooked meal',
        'Freshly prepared surplus lunch portions packed in clean food-grade containers.',
        20,
        '20:30',
        '14 Market Street, Kitchen Back Entrance',
        'Kept hot / insulated',
        'available'
    )
ON CONFLICT (id) DO NOTHING;
