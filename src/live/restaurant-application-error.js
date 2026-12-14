// Translate only known public errors; never render raw server details.
const fields=new Map([
 ['Invalid business','Revisá el nombre del negocio: debe tener entre 2 y 120 caracteres.'],
 ['Invalid owner','Revisá el nombre del propietario: debe tener entre 2 y 80 caracteres.'],
 ['Invalid location','Revisá la ubicación: debe tener entre 3 y 180 caracteres.'],
 ['Invalid type','Revisá el tipo de negocio: debe tener entre 2 y 60 caracteres.'],
 ['Invalid notes','Acortá la información adicional a 400 caracteres o menos.']
]);
export function restaurantApplicationError(error){
 const code=error?.code,status=error?.status;
 if(code==='INVALID_APPLICATION_PHONE')return 'Revisá el teléfono: ingresá solo los 8 dígitos, sin +504.';
 if(code==='INVALID_APPLICATION_PLAN')return 'Elegí un plan de la lista: Cloud, Local o Plus.';
 if(code==='INVALID_EMAIL')return 'Revisá el formato de tu correo electrónico.';
 if(code==='INVALID_INPUT')return fields.get(error?.details?.message)??'Revisá los campos del formulario, incluido el teléfono de 8 dígitos y el plan elegido.';
 if(code==='RATE_LIMITED'||status===429)return 'Se alcanzó el límite de solicitudes. Esperá unos minutos antes de reintentar.';
 if(code==='SIN_CONEXION'||status===0)return 'La conexión se interrumpió. Tus datos siguen en el formulario; reconectate y reintentá.';
 if(code==='ORIGIN_FORBIDDEN'||status===403||status===401)return 'No se pudo autorizar el envío desde esta pantalla. Abrí Dvolada Restaurantes de Pruebas y reintentá.';
 if(status===404||status===405||code==='RESPUESTA_INVALIDA')return 'Esta pantalla no pudo comunicarse con el servicio de afiliación. Actualizá la app o probá desde Dvolada Restaurantes en el navegador.';
 if(status>=500)return 'El servicio de afiliación no está disponible por el momento. Tus datos siguen en el formulario; intentá más tarde.';
 if(status===400||status===413||status===415||status===422)return 'El formulario tiene datos que no se pudieron procesar. Revisá los campos y acortá la información adicional.';
 return 'No se confirmó el envío. Tus datos siguen en el formulario; reintentá. Si vuelve a fallar, contactá a soporte.';
}
