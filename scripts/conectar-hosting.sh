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
case "${1:-}" in
  --continuar) echo "Se comprobarán el grupo y el proveedor que ya se crearon." ;;
  '') echo "Se habilitarán las API necesarias y se preparará la conexión con GitHub." ;;
  *) fail "La única opción admitida es --continuar." ;;
esac
echo "No se modificarán usuarios, Firestore ni la facturación."
read -r -p 'Para autorizar escribe SI y pulsa Enter: ' respuesta
[[ "$respuesta" == SI ]] || fail "Cancelado sin cambios."
if [[ "${1:-}" != --continuar ]]; then
  gcloud services enable iam.googleapis.com cloudresourcemanager.googleapis.com sts.googleapis.com firebasehosting.googleapis.com --project="$project"
  if ! gcloud iam workload-identity-pools describe "$pool" "${scope[@]}" >/dev/null 2>&1; then
    gcloud iam workload-identity-pools create "$pool" "${scope[@]}" --display-name="Portal del taller en GitHub"
  fi
  if ! gcloud iam workload-identity-pools providers describe "$provider" "${providers[@]}" >/dev/null 2>&1; then
    gcloud iam workload-identity-pools providers create-oidc "$provider" "${providers[@]}" \
      --issuer-uri="$issuer" --attribute-mapping='google.subject=assertion.repository_id' \
      --attribute-condition="$condition" --display-name='Portal desde main'
  fi
fi
# Una lista vacía justo después de la creación no es evidencia de otro proveedor.
# Comprobar tanto la lista del grupo como la configuración del recurso individual.
verificado=no
for espera in 0 4 8 12 16 20; do
  if (( espera )); then
    echo "Google aún no muestra el proveedor. Reintentando en $espera segundos…"
    sleep "$espera"
  fi
  lista=$(gcloud iam workload-identity-pools providers list "${providers[@]}" --format=json) ||
    fail "No se pudo consultar el grupo. No se asignó el permiso."
  cantidad=$(python3 -c '
import json,sys
rows=json.load(sys.stdin)
if not isinstance(rows,list): sys.exit("Respuesta de Google no reconocida.")
print(len(rows))
' <<<"$lista") || fail "No se pudo verificar la lista."
  if [[ "$cantidad" == 0 ]]; then continue; fi
  [[ "$cantidad" == 1 ]] || fail "Google informa de $cantidad proveedores en portal-github. No se asignó el permiso."
  nombre=$(python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["name"])' <<<"$lista")
  [[ "$nombre" == "projects/$number/locations/global/workloadIdentityPools/$pool/providers/$provider" ]] ||
    fail "El proveedor del grupo no es el esperado. No se asignó el permiso."
  detalle=$(gcloud iam workload-identity-pools providers describe "$provider" "${providers[@]}" --format=json) ||
    fail "No se pudo consultar portal-main. No se asignó el permiso."
  python3 -c '
import json,sys
p=json.load(sys.stdin)
oidc=p.get("oidc",{})
checks={
    "nombre": p.get("name")==sys.argv[3],
    "estado": p.get("state")=="ACTIVE" and not p.get("disabled"),
    "emisor": oidc.get("issuerUri")==sys.argv[1],
    "audiencia": not oidc.get("allowedAudiences"),
    "claves": not oidc.get("jwksJson"),
    "condición del repositorio": p.get("attributeCondition")==sys.argv[2],
    "identidad": p.get("attributeMapping")=={"google.subject":"assertion.repository_id"}
}
fallos=[k for k,v in checks.items() if not v]
if fallos: sys.exit("No coincide " + ", ".join(fallos) + ". No se asignó el permiso.")
' "$issuer" "$condition" "$nombre" <<<"$detalle"
  verificado=si
  break
done
[[ "$verificado" == si ]] || fail "Google sigue mostrando 0 proveedores. No se asignó el permiso."
echo "Proveedor portal-main verificado."
for intento in 1 2 3 4; do
  if gcloud projects add-iam-policy-binding "$project" --member="$member" \
    --role=roles/firebasehosting.admin --condition=None --quiet --format=none; then
    echo 'Hosting autorizado. Ya puedes continuar con la publicación desde GitHub.'
    exit 0
  fi
  if [[ $intento -lt 4 ]]; then sleep 10; fi
done
fail "No se pudo asignar el permiso de Hosting."
