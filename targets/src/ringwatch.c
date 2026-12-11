/* RingWatch - "BlinkShield", the kernel driver of the mission "Ring 0 is watching".
   What it does:
     - a device, \\.\BlinkShield, with three control codes
     - 222000 REGISTER: the calling process becomes the protected one
     - 222004 CHECK:    name and serial in, verdict out. The serial check runs here, in ring 0, and it asks
                        the kernel whether the protected process has a debugger
     - 222008 STATUS:   how many handles it has weakened, and whether a debugger is attached
     - an object callback: whoever opens a handle to the protected process loses the rights to read, write
       or allocate its memory, to start threads in it and to suspend it
   Build: see build.sh (zig cc ... -nostdlib -shared -Wl,--subsystem,native -Wl,-e,DriverEntry ... -lntoskrnl),
          then python drv_fix.py bin/ringwatch.sys, then sign with a test certificate. */
#include <ddk/ntddk.h>

NTKERNELAPI BOOLEAN NTAPI PsIsProcessBeingDebugged(PEPROCESS Process);

#define IOCTL_REGISTER 0x222000
#define IOCTL_CHECK 0x222004
#define IOCTL_STATUS 0x222008
#define STRIP 0x083A      /* VM_OPERATION 8 | VM_READ 10 | VM_WRITE 20 | CREATE_THREAD 2 | SUSPEND_RESUME 800 */

typedef struct { char name[32]; ULONG a, b; } CHECK_IN;
typedef struct { ULONG verdict; } CHECK_OUT;
typedef struct { ULONG stripped, debugged; } STATUS_OUT;

static PEPROCESS g_proc;
static LONG g_stripped;
static PVOID g_reg;
static PDEVICE_OBJECT g_dev;

#define ROL(v, n) (((v) << (n)) | ((v) >> (32 - (n))))

static OB_PREOP_CALLBACK_STATUS NTAPI pre_open(PVOID ctx, POB_PRE_OPERATION_INFORMATION info)
{
    ACCESS_MASK *want;
    PEPROCESS guarded = g_proc;
    (void)ctx;
    if (!guarded || info->Object != (PVOID)guarded) return OB_PREOP_SUCCESS;
    if (info->KernelHandle || PsGetCurrentProcess() == guarded) return OB_PREOP_SUCCESS;
    want = info->Operation == OB_OPERATION_HANDLE_CREATE
               ? &info->Parameters->CreateHandleInformation.DesiredAccess
               : &info->Parameters->DuplicateHandleInformation.DesiredAccess;
    if (*want & STRIP) {
        *want &= ~STRIP;
        InterlockedIncrement(&g_stripped);
    }
    return OB_PREOP_SUCCESS;
}

__attribute__((noinline)) static ULONG check(const CHECK_IN *in)
{
    ULONG h = 0x52494E47, n = 0, k;
    k = 0x30C0FFEE ^ (PsIsProcessBeingDebugged(g_proc) ? 0xD3B06000 : 0);
    for (; n < 32 && in->name[n]; n++) {
        h = (h + (UCHAR)in->name[n]) * 0x01000193;
        h ^= h >> 15;
    }
    if (n < 3) return 0x0BADC0DE;
    if (in->a != (h ^ k)) return 0x0BADC0DE;
    if (in->b != ROL(h, 9) + k * n) return 0x0BADC0DE;
    return 0x600DC0DE;
}

static NTSTATUS NTAPI dispatch_open_close(PDEVICE_OBJECT dev, PIRP irp)
{
    (void)dev;
    irp->IoStatus.Status = STATUS_SUCCESS;
    irp->IoStatus.Information = 0;
    IoCompleteRequest(irp, IO_NO_INCREMENT);
    return STATUS_SUCCESS;
}

static NTSTATUS NTAPI dispatch_control(PDEVICE_OBJECT dev, PIRP irp)
{
    PIO_STACK_LOCATION sp = IoGetCurrentIrpStackLocation(irp);
    ULONG code = sp->Parameters.DeviceIoControl.IoControlCode;
    ULONG inlen = sp->Parameters.DeviceIoControl.InputBufferLength;
    ULONG outlen = sp->Parameters.DeviceIoControl.OutputBufferLength;
    PVOID buf = irp->AssociatedIrp.SystemBuffer;
    NTSTATUS st = STATUS_INVALID_DEVICE_REQUEST;
    ULONG_PTR done = 0;
    (void)dev;
    if (code == IOCTL_REGISTER) {
        PEPROCESS me = PsGetCurrentProcess(), old;
        ObReferenceObject(me);
        old = (PEPROCESS)InterlockedExchangePointer((PVOID *)&g_proc, me);
        if (old) ObDereferenceObject(old);
        st = STATUS_SUCCESS;
    } else if (code == IOCTL_CHECK) {
        st = STATUS_INVALID_PARAMETER;
        if (g_proc && PsGetCurrentProcess() == g_proc && inlen == sizeof(CHECK_IN) && outlen >= sizeof(CHECK_OUT)) {
            ULONG v = check((const CHECK_IN *)buf);
            ((CHECK_OUT *)buf)->verdict = v;
            done = sizeof(CHECK_OUT);
            st = STATUS_SUCCESS;
        }
    } else if (code == IOCTL_STATUS) {
        st = STATUS_INVALID_PARAMETER;
        if (outlen >= sizeof(STATUS_OUT)) {
            PEPROCESS p = g_proc;
            ((STATUS_OUT *)buf)->stripped = (ULONG)g_stripped;
            ((STATUS_OUT *)buf)->debugged = p && PsIsProcessBeingDebugged(p) ? 1 : 0;
            done = sizeof(STATUS_OUT);
            st = STATUS_SUCCESS;
        }
    }
    irp->IoStatus.Status = st;
    irp->IoStatus.Information = done;
    IoCompleteRequest(irp, IO_NO_INCREMENT);
    return st;
}

static VOID NTAPI unload(PDRIVER_OBJECT drv)
{
    UNICODE_STRING link = RTL_CONSTANT_STRING(L"\\DosDevices\\BlinkShield");
    PEPROCESS old;
    (void)drv;
    if (g_reg) ObUnRegisterCallbacks(g_reg);
    old = (PEPROCESS)InterlockedExchangePointer((PVOID *)&g_proc, NULL);
    if (old) ObDereferenceObject(old);
    IoDeleteSymbolicLink(&link);
    if (g_dev) IoDeleteDevice(g_dev);
}

NTSTATUS NTAPI DriverEntry(PDRIVER_OBJECT drv, PUNICODE_STRING reg)
{
    UNICODE_STRING name = RTL_CONSTANT_STRING(L"\\Device\\BlinkShield");
    UNICODE_STRING link = RTL_CONSTANT_STRING(L"\\DosDevices\\BlinkShield");
    UNICODE_STRING altitude = RTL_CONSTANT_STRING(L"321000");
    static OB_OPERATION_REGISTRATION op;
    static OB_CALLBACK_REGISTRATION cb;
    NTSTATUS st;
    (void)reg;
    st = IoCreateDevice(drv, 0, &name, FILE_DEVICE_UNKNOWN, 0, FALSE, &g_dev);
    if (!NT_SUCCESS(st)) return st;
    st = IoCreateSymbolicLink(&link, &name);
    if (!NT_SUCCESS(st)) {
        IoDeleteDevice(g_dev);
        return st;
    }
    drv->MajorFunction[IRP_MJ_CREATE] = dispatch_open_close;
    drv->MajorFunction[IRP_MJ_CLOSE] = dispatch_open_close;
    drv->MajorFunction[IRP_MJ_DEVICE_CONTROL] = dispatch_control;
    drv->DriverUnload = unload;

    op.ObjectType = PsProcessType;
    op.Operations = OB_OPERATION_HANDLE_CREATE | OB_OPERATION_HANDLE_DUPLICATE;
    op.PreOperation = pre_open;
    cb.Version = OB_FLT_REGISTRATION_VERSION;
    cb.OperationRegistrationCount = 1;
    cb.Altitude = altitude;
    cb.OperationRegistration = &op;
    st = ObRegisterCallbacks(&cb, &g_reg);
    if (!NT_SUCCESS(st)) {
        g_reg = NULL;
        IoDeleteSymbolicLink(&link);
        IoDeleteDevice(g_dev);
        return st;
    }
    return STATUS_SUCCESS;
}
