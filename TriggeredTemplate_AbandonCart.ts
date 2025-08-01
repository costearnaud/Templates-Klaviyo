import { RecommendationsConfig, RecipeReferenceLookup, RecipeReference, recommend } from "recs";
import { UserAttributeLookup, UserAttributeReference, UserSegmentLookup, UserSegmentReference } from "common";

export class JourneyBuilderTriggerUtils {
    static DEFAULT_CATALOG_OBJECT = "Product";
    static DEFAULT_CATALOG_OBJECT_ATTRIBUTES = ["id", "name", "imageUrl", "url", "price"];
    static MAX_RECOMMENDATIONS = 8;

    // ================================== Catalog Localization =====================================
    // If you use catalog localization and would like to receive localized catalog data
    // in Marketing Cloud, change the value of 'IS_CATALOG_LOCALIZED' to true.
    // =============================================================================================
    static IS_CATALOG_LOCALIZED = false;

    static getFlatItems(context: CampaignComponentContext, catalogObject: string, ids: string[]): any[] {
        const locale: string = context.locale || "";

        return context.services.catalog
            .findItems(catalogObject, ids)
            .map((item) => item.toFlatJSON(
                JourneyBuilderTriggerUtils.DEFAULT_CATALOG_OBJECT_ATTRIBUTES,
                JourneyBuilderTriggerUtils.IS_CATALOG_LOCALIZED ? locale : null
            ));
    }

    static getUserAttributeValue(attributeId: string, user: User) {
        return (user?.attributes?.[attributeId] as Attribute|undefined)?.value?.toString() || "";
    }

    static getUserSegments(segments: UserSegmentReference[], user: User) {
        if (segments?.length && user?.segmentMembership?.length) {
            const selectedSegments: string[] = segments.map((s) => s.id);
            return user.segmentMembership
                .filter((sm) => selectedSegments.includes(sm.segmentId))
                .map((sm) => sm.segmentName).join(",");
        }
        return "";
    }

    static getRecommendations(recipe: RecipeReference, context: CampaignComponentContext) {
        let result = [];

        if (recipe) {
            const recipeConfig = new RecommendationsConfig();
            recipeConfig.maxResults = JourneyBuilderTriggerUtils.MAX_RECOMMENDATIONS;
            recipeConfig.recipe = recipe;
            if (recipeConfig?.recipe?.id) {
                const recs = recommend(context, recipeConfig).map((i) => i.id);
                result = JourneyBuilderTriggerUtils.getFlatItems(context, recipeConfig.itemType, recs);
            }
        }

        try {
            return JSON.stringify(result);
        } catch (ex) {
            return "[]"
        }

    }

    static getTriggerContext(context: CampaignComponentContext): any {
        const result = {};

        if (context.trigger?.type) {
            result["Trigger_Type"] = context.trigger.type;
            let trigger:any;
            const items: any[] = [];
            switch (context.trigger.type) {
                case "SegmentLeave":
                case "SegmentJoin":
                    trigger = context.trigger as SegmentTrigger;
                    result["Trigger_Segment"] = trigger.segmentName;
                    result["Trigger_Catalog_Items"] = JSON.stringify(context.user.currentCart.lineItems);
                    break;
                case "EventAction":
                    trigger = context.trigger as ActionTrigger;
                    result["Trigger_Action"] = trigger.action;
                    
                    // On différencie l'action "Purchase" des autres.
                    if (trigger.action === "Purchase") {
                        
                        // On récupère la dernière commande validée
                        const order = context.user.getLatestOrderByStatus("Purchased");

                        // On vérifie si une commande a bien été trouvée
                        if (order) {
                            
                            // On mappe les champs de la commande vers les colonnes de la DE
                            result["orderId"] = order.id || "";
                            result["orderTotalValue"] = order.totalValue || 0;
                            result["currency"] = order.totalValueCurrency || "CAD";

                            // On formate la date d'achat pour la rendre compatible avec le champ Date de MC
                            if (order.purchaseDate) {
                                result["purchaseDate"] = order.purchaseDate.toISOString().slice(0, 19).replace('T', ' ');
                            }

                            // On place le tableau complet des produits achetés dans Trigger_Catalog_Items
                            result["Trigger_Catalog_Items"] = JSON.stringify(order.lineItems || []);

                        } else {
                             // Sécurité au cas où aucune commande ne serait trouvée
                            result["Trigger_Catalog_Items"] = "[]";
                        }

                    } else { // Pour les actions 'Add To Cart', 'Remove From Cart' et 'View Item'
                        result["Trigger_Catalog_Items"] = JSON.stringify(context.user.currentCart.lineItems);
                        result["cart_UpdateDate"] = context.user.currentCart.updated.toISOString().slice(0, 19).replace('T', ' ');
                        result["cart_CreateDate"] = context.user.currentCart.created.toISOString().slice(0, 19).replace('T', ' ');
                    }
                    break;
                default:
                    trigger = context.trigger as CatalogTrigger;

                    if (trigger.itemIdsByType) {
                        Object.keys(trigger.itemIdsByType).forEach((catalogObject) => {
                            items.push(...JourneyBuilderTriggerUtils.getFlatItems(
                                context, catalogObject, trigger.itemIdsByType[catalogObject]
                            ));
                        });
                    }

                    try {
                        result["Trigger_Catalog_Items"] = JSON.stringify(items);
                    } catch (ex) {}
                    break;
            }
        }

        return result;
    }
}

export class JourneyBuilderTriggerPayload {
    @title(" ")
    @header("User Attributes")
    @headerSubtitle(`After you select user attributes, create a field for each user attribute in the event data
        extension in Marketing Cloud. Data extension field names must match user attribute names.`)
    @lookupOptions(() => new UserAttributeLookup())
    attributes: UserAttributeReference[];

    @title(" ")
    @header("Recommendations")
    @headerSubtitle(`After you select a recipe, create a Recommendations field in the event data extension in
        Marketing Cloud. Doing so allows you to add a Recommendations block to an email in Marketing Cloud.`)
    @lookupOptions(() => new RecipeReferenceLookup(JourneyBuilderTriggerUtils.DEFAULT_CATALOG_OBJECT))
    recipe: RecipeReference;

    @title("Include Additional Recommendations")
    @subtitle(`After you select a recipe, create an Additional_Recommendations field in the event data extension in
        Marketing Cloud. Doing so allows you to add an Additional Recommendations block to an email in Marketing Cloud.`)
    includeAdditionalRecommendations: boolean = false;

    @title(" ")
    @shownIf(this, (self) => self.includeAdditionalRecommendations)
    @lookupOptions(() => new RecipeReferenceLookup(JourneyBuilderTriggerUtils.DEFAULT_CATALOG_OBJECT))
    additionalRecipe: RecipeReference;

    @title("Include User Segments")
    @subtitle(`After you select segments, create an Additional_Segment field in the event data extension in 
        Marketing Cloud.`)
    includeSegments: boolean = false;

    @title(" ")
    @shownIf(this, (self) => self.includeSegments)
    @lookupOptions(() => new UserSegmentLookup())
    segments: UserSegmentReference[];

    getPayload(context: CampaignComponentContext) {
        const triggerContext = JourneyBuilderTriggerUtils.getTriggerContext(context);
        
        const result = {
            "Campaign": context.campaignId,
            "Experience": context.experienceId,
            ...triggerContext
        };

        this.attributes?.forEach((attr) => {
            result[attr.id] = JourneyBuilderTriggerUtils.getUserAttributeValue(attr.id, context.user);
        });
        
        if (this.includeSegments) {
            result["Segments"] = JourneyBuilderTriggerUtils.getUserSegments(this.segments, context.user);
        }

        if (this.includeAdditionalRecommendations) {
            result["Additional_Recommendations"] =
                JourneyBuilderTriggerUtils.getRecommendations(this.additionalRecipe, context);
        }

        result["Recommendations"] = JourneyBuilderTriggerUtils.getRecommendations(this.recipe, context);

        return result;
    }
}

export class JourneyBuilderTriggerTemplate implements CampaignTemplateComponent {
    @title(" ")
    @header("Optional Settings")
    @headerSubtitle(`By default, the trigger includes the ContactKey and Trigger_Type fields. Depending on the
        trigger type, it could also include Trigger_Segment, Trigger_Action, and Trigger_Catalog_Items fields.
        Create these fields in your Marketing Cloud data extension in order to store the data in Marketing Cloud.
        Select any of the following optional settings so your developer can use the data in the Journey for this
        campaign. For the data from the options you select to be available in Journey Builder, create the fields
        in the Marketing Cloud Data Extension.`)
    templateConfig: JourneyBuilderTriggerPayload = new JourneyBuilderTriggerPayload();

    run(context: CampaignComponentContext) {
        return this.templateConfig.getPayload(context);
    }
}