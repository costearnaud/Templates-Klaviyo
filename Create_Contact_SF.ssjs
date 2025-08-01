<script runat="server">
    Platform.Load("core", "1");
  
    Write("Bienvenue dans la page du script Create_Contact_SF");
    //var sourceDeName = Platform.Request.GetQueryStringParameter("deKey");
    var sourceDeName = "startedPayment_Chelsea_ACC";
    var sourceDE = DataExtension.Init(sourceDeName);
    var data = sourceDE.Rows.Retrieve();
  
    Write("<br><br>DE : " + sourceDeName + " / Nb de lignes dans la DE Source : "+ data.length);

    if (data && data.length > 0) {
        
        for (var i = 0; i < data.length; i++) {
            
            var email = data[i].emailAddress;
            var firstName = data[i].firstName;
            var lastName = data[i].lastName;
            var profileId = data[i].profileId;

            try {
                // 1. On construit la chaîne AMPScript en "cassant" les délimiteurs
                var ampscriptCheck = '';
              
                ampscriptCheck += '%%' + '[ SET @rows = RetrieveSalesforceObjects("Contact", "Id", "Email", "=", "' + email + '");';
                ampscriptCheck += ' SET @contactId = Field(Row(@rows, 1), "Id"); ';
                ampscriptCheck += ' SET @count = RowCount(@rows); ]' + '%%';

                Platform.Function.TreatAsContent(ampscriptCheck);
                
                var contactCount = Platform.Variable.GetValue("count");
                var contactId = Platform.Variable.GetValue("contactId");

                // 2. Si le compte est de 0, le contact n'existe pas.
                if (contactCount == 0) {

                    // 2.a On construit la chaîne de création du Contact
                    var ampscriptCreate = '%%' + '[ CreateSalesforceObject("Contact", 3, "LastName", "' + lastName + '", "FirstName", "' + firstName + '", "Email", "' + email + '") ]' + '%%';
                    
                    Platform.Function.TreatAsContent(ampscriptCreate);

                    // 2.b On récupère l'ID du contact que l'on vient de créer
                    var ampscriptGetNewId = '';
                    ampscriptGetNewId += '%%' + '[ ';
                    ampscriptGetNewId += '  SET @newId = Field(Row(RetrieveSalesforceObjects("Contact", "Id", "Email", "=", "' + email + '"), 1), "Id"); ';
                    ampscriptGetNewId += ']' + '%%';
                    ampscriptGetNewId += '%%' + '=v(@newId)=' + '%%';
                    
                    contactId = Platform.Function.TreatAsContent(ampscriptGetNewId);

                    Write("<br>Création réussie pour : " + email);

                } else {
                    Write("<br>Le contact " + email + " existe déjà. Pas de création. Contact ID = " + contactId);
                }

                // 3. Mettre à jour la DE source avec l'ID du contact

                var updateResult = Platform.Function.UpdateData(
                        sourceDeName,   // 1. clé DE MAJ
                        ["profileId"],  // 2. Tableau des colonnes clé
                        [profileId],    // 3. Tableau des valeurs clé
                        ["ContactKey"], // 4. Tableau des colonnes à mettre à jour
                        [contactId]     // 5. Tableau des nouvelles valeurs
                    );
                Write("<br>La DE source a été mise à jour, result : " + updateResult);

            } catch (e) {
                Write("<br>Erreur pour l'email " + email + ": " + Stringify(e));
            }
        }
    }
</script>