#!/usr/bin/env bash
# Ejecutar una vez en Google Cloud Shell con la cuenta que administra el taller.
# No requiere contraseñas en el script, claves de servicio ni acceso a los datos.
set -euo pipefail
project=taller-san-martin
number=869291152689
pool=portal-github
provider=portal-main
issuer=https://token.actions.githubusercontent.com
condition="assertion.repository_owner_id == '332671710' && assertion.repository_id == '1497150246' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'bjxcdiego/taller-san-martin/.github/workflows/portal.yml@refs/heads/main' && assertion.event_name in ['push','workflow_dispatch']"
scope=(--project="$project" --location=global)
providers=("${scope[@]}" --workload-identity-pool="$pool")
member="principal://iam.googleapis.com/projects/$number/locations/global/workloadIdentityPools/$pool/subject/1497150246"
fail(){ echo "$1" >&2; exit 1; }
command -v gcloud >/dev/null || fail "Abre Google Cloud Shell para ejecutar este archivo."
real=$(gcloud projects describe "$project" --format='value(projectNumber)')
[[ "$real" == "$number" ]] || fail "El proyecto no coincide. Se detuvo la configuración."
echo "Proyecto confirmado: $project ($real)"
echo "El flujo portal.yml de main en bjxcdiego/taller-san-martin podrá administrar Firebase Hosting."
echo "Se habilitarán las API necesarias y una identidad temporal para las publicaciones."
echo "No se modificarán usuarios, Firestore ni la facturación."
read -r -p 'Para autorizar escribe SI y pulsa Enter: ' respuesta
[[ "$respuesta" == SI ]] || fail "Cancelado sin cambios."
gcloud services enable iam.googleapis.com cloudresourcemanager.googleapis.com sts.googleapis.com firebasehosting.googleapis.com --project="$project"
if ! gcloud iam workload-identity-pools describe "$pool" "${scope[@]}" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create "$pool" "${scope[@]}" --display-name="Portal del taller en GitHub"
fi
if ! gcloud iam workload-identity-pools providers describe "$provider" "${providers[@]}" >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc "$provider" "${providers[@]}" \
    --issuer-uri="$issuer" --attribute-mapping='google.subject=assertion.repository_id' \
    --attribute-condition="$condition" --display-name='Portal desde main'
fi
# No conceder el rol si ya existe una configuración con confianza más amplia.
gcloud iam workload-identity-pools providers list "${providers[@]}" --format=json |
python3 -c '
import json,sys
rows=json.load(sys.stdin)
if len(rows)!=1: sys.exit("Hay otros proveedores en el grupo. Revisa la configuración.")
p=rows[0]
oidc=p.get("oidc",{})
if not (p["name"].endswith("/providers/portal-main") and
        p.get("state")=="ACTIVE" and not p.get("disabled") and
        oidc.get("issuerUri")==sys.argv[1] and not oidc.get("allowedAudiences") and
        not oidc.get("jwksJson") and
        p.get("attributeCondition")==sys.argv[2] and
        p.get("attributeMapping")=={"google.subject":"assertion.repository_id"}):
    sys.exit("El proveedor no coincide. No se asignó el permiso.")
' "$issuer" "$condition"
for intento in 1 2 3 4; do
  if gcloud projects add-iam-policy-binding "$project" --member="$member" \
    --role=roles/firebasehosting.admin --condition=None --quiet --format=none; then
    echo 'Hosting autorizado. Ya puedes continuar con la publicación desde GitHub.'
    exit 0
  fi
  if [[ $intento -lt 4 ]]; then sleep 10; fi
done
fail "No se pudo asignar el permiso de Hosting."
