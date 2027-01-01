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
id=portal-gh-1497150246
sa="$id@$project.iam.gserviceaccount.com"
marca="Publicador de Hosting para bjxcdiego/taller-san-martin 1497150246"
echo "Se habilitará IAM Credentials y se configurará $sa sin crear claves."
echo "Solo el flujo verificado podrá solicitar credenciales de esta cuenta para Hosting."
echo "Se retirará el permiso directo de Hosting del mismo flujo tras verificar el nuevo."
echo "No se modificarán los usuarios del taller, Firestore ni la facturación."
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
reintentar(){
  local espera
  for espera in 0 5 10 15 20 30; do
    if (( espera )); then sleep "$espera"; fi
    if "$@"; then return 0; fi
  done
  return 1
}
gcloud services enable iamcredentials.googleapis.com --project="$project"
if ! gcloud iam service-accounts describe "$sa" --project="$project" --format=none 2>/dev/null; then
  gcloud iam service-accounts create "$id" --project="$project" --description="$marca" \
    --display-name="Portal del taller desde GitHub"
fi
cuenta=$(reintentar gcloud iam service-accounts describe "$sa" --project="$project" --format=json)
python3 -c '
import json,sys
a=json.load(sys.stdin)
if a.get("email")!=sys.argv[1] or a.get("description")!=sys.argv[2] or a.get("disabled"):
    sys.exit("La cuenta preexistente no corresponde a este publicador. Se detuvo la operación.")
' "$sa" "$marca" <<<"$cuenta"
politica=$(reintentar gcloud iam service-accounts get-iam-policy "$sa" --project="$project" --format=json)
python3 -c '
import json,sys
for b in json.load(sys.stdin).get("bindings",[]):
    if b.get("role")!="roles/iam.workloadIdentityUser" or b.get("members")!=[sys.argv[1]] or b.get("condition"):
        sys.exit("La cuenta tiene otra política de acceso. No se añadieron permisos.")
' "$member" <<<"$politica"
revisar_proyecto(){
  gcloud projects get-iam-policy "$project" --format=json | python3 -c '
import json,sys
destino,origen=sys.argv[1:]
directo=nuevo=False
for b in json.load(sys.stdin)["bindings"]:
    hosting=b.get("role")=="roles/firebasehosting.admin" and not b.get("condition")
    if destino in b.get("members",[]):
        if not hosting: sys.exit("La cuenta ya tiene otro permiso. Revisa el proyecto.")
        nuevo=True
    if origen in b.get("members",[]) and hosting: directo=True
print(int(directo),int(nuevo))
' "serviceAccount:$sa" "$member"
}
estado=$(revisar_proyecto)
reintentar gcloud iam service-accounts add-iam-policy-binding "$sa" --project="$project" \
  --member="$member" --role=roles/iam.workloadIdentityUser --condition=None --quiet --format=none
reintentar gcloud projects add-iam-policy-binding "$project" --member="serviceAccount:$sa" \
  --role=roles/firebasehosting.admin --condition=None --quiet --format=none
comprobar_nuevo(){
  local resultado
  resultado=$(revisar_proyecto) || return 1
  [[ "$resultado" == *" 1" ]]
}
reintentar comprobar_nuevo || fail "No se confirmó el nuevo permiso de Hosting."
if [[ "$estado" == "1 "* ]]; then
  gcloud projects remove-iam-policy-binding "$project" --member="$member" \
    --role=roles/firebasehosting.admin --condition=None --quiet --format=none
fi
echo "Publicador listo. Ya puedes volver al chat."
