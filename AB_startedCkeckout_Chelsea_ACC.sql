SELECT
    ContactKey,
    firstName,
    lastName,
    Trigger_Catalog_Items,
    emailAddress,
    Recommendations,
    user_location_name,
    user_sub_location_name,
    buying_language,
    Trigger_Type,
    Trigger_Action,
    cart_UpdateDate,
    cart_CreateDate,
    profileId
FROM (
    SELECT
        ContactKey,
        firstName,
        lastName,
        Trigger_Catalog_Items,
        emailAddress,
        Recommendations,
        user_location_name,
        user_sub_location_name,
        buying_language,
        Trigger_Type,
        Trigger_Action,
        cart_UpdateDate,
        cart_CreateDate,
        profileId,
        ROW_NUMBER() OVER(PARTITION BY profileId, cart_CreateDate ORDER BY cart_UpdateDate DESC) as rn
    FROM
        MCP_Events_Cart
    WHERE
        user_location_name = 'Chelsea'
        AND user_sub_location_name = 'ACC'
        AND cart_UpdateDate < DATEADD(hour, -1, GETUTCDATE())
        AND cart_UpdateDate > DATEADD(day, -3, GETUTCDATE())
        AND Trigger_Action IN ('Add To Cart', 'Remove From Cart')
) AS RankedEvents
WHERE rn = 1
AND NOT EXISTS(select 1 from MCP_Events_Cart e
    WHERE e.profileId = RankedEvents.profileId
    AND e.cart_CreateDate = RankedEvents.cart_CreateDate
    AND e.Trigger_Action = 'View Item')
AND NOT EXISTS(select 1 from MCP_Events_Purchase p
    WHERE p.profileId = RankedEvents.profileId
    AND p.purchaseDate > RankedEvents.cart_CreateDate
    AND p.purchaseDate < DATEADD(hour, 4, RankedEvents.cart_CreateDate))